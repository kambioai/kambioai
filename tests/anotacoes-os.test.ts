import { afterAll, describe, expect, it } from "vitest";

import { admin, criarEmpresaComUsuario, criarUsuarioLogado, limpar, temSupabase } from "./apoio-supabase";

// PLAN-11 Fase 4 (migração 0056) contra o banco: quem pode gravar relato e
// observações, isolamento entre oficinas e dia fechado.
const d = temSupabase ? describe : describe.skip;

d("relato e observações da OS (banco)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];
  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  async function oficina(nome: string) {
    const e = await criarEmpresaComUsuario({
      nomeEmpresa: `Oficina Anotacao ${nome}`,
      email: `anot_${nome}_${Date.now()}@teste.kambio`,
      papel: "patrao", nomeItem: "Pastilha", custo: 1, preco: 2,
    });
    empresas.push(e.empresaId);
    usuarios.push(e.userId);
    return e;
  }
  async function membro(empresaId: string, papel: "funcionario" | "gerente") {
    const u = await criarUsuarioLogado(`anot_${papel}_${Date.now()}@teste.kambio`);
    usuarios.push(u.id);
    await admin().from("membros").insert({ usuario_id: u.id, empresa_id: empresaId, papel, ativo: true });
    return u.sb;
  }
  type Cliente = Awaited<ReturnType<typeof oficina>>["sb"];
  const abrir = async (sb: Cliente, empresaId: string) => {
    const { data, error } = await sb.rpc("registrar_os", {
      p_empresa_id: empresaId, p_veiculo_id: null, p_cliente_id: null, p_status: "em_servico",
      p_total: 0, p_custo_total: 0, p_taxa: 0, p_forma_pagamento: null, p_parcelas: 1,
      p_origem: "manual", p_transcricao: "", p_itens: [],
    });
    expect(error).toBeNull();
    return data as string;
  };
  const salvar = async (sb: Cliente, id: string, relato: string) =>
    (await sb.rpc("salvar_anotacoes_os", { p_os_id: id, p_relato: relato, p_observacoes: "  " })).error;
  const ler = async (id: string) =>
    (await admin().from("ordens_servico").select("relato, observacoes").eq("id", id).single()).data;

  it("gestor em qualquer OS, funcionário só na própria, outra oficina nunca", async () => {
    const [a, b] = await Promise.all([oficina("a"), oficina("b")]);
    const [func, ger] = await Promise.all([membro(a.empresaId, "funcionario"), membro(a.empresaId, "gerente")]);
    const [doPatrao, doFunc] = await Promise.all([abrir(a.sb, a.empresaId), abrir(func, a.empresaId)]);

    expect(await salvar(func, doFunc, " Barulho ")).toBeNull();
    expect(await ler(doFunc)).toEqual({ relato: "Barulho", observacoes: null });
    const v = await func.from("vw_ordens_funcionario").select("relato").eq("id", doFunc).single();
    expect(v.data?.relato).toBe("Barulho");

    expect((await salvar(func, doPatrao, "x"))?.message).toContain("lançamentos");
    expect((await salvar(b.sb, doFunc, "x"))?.message).toContain("não encontrada");
    expect(await ler(doPatrao)).toEqual({ relato: null, observacoes: null });
    expect(await ler(doFunc)).toEqual({ relato: "Barulho", observacoes: null });

    expect(await salvar(ger, doFunc, "Gerente")).toBeNull();
    expect(await salvar(a.sb, doFunc, "Patrão")).toBeNull();

    // Dia fechado: só o patrão.
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const f = await admin().from("fechamentos").insert({ empresa_id: a.empresaId, data: hoje });
    expect(f.error).toBeNull();
    expect((await salvar(func, doFunc, "x"))?.message).toContain("fechado");
    expect((await salvar(ger, doFunc, "x"))?.message).toContain("fechado");
    expect(await salvar(a.sb, doFunc, "Depois")).toBeNull();
    expect((await ler(doFunc))?.relato).toBe("Depois");
  }, 60_000);
});
