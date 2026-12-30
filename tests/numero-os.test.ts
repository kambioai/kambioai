import { afterAll, describe, expect, it } from "vitest";

import { admin, criarEmpresaComUsuario, criarUsuarioLogado, limpar, temSupabase } from "./apoio-supabase";

// PLAN-11 Fase 2 (migração 0053) contra o banco: número por oficina, data de
// entrega e quem pode editar os dados da empresa.
const d = temSupabase ? describe : describe.skip;

d("número da OS e dados da oficina (banco)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];
  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  async function oficina(nome: string) {
    const e = await criarEmpresaComUsuario({
      nomeEmpresa: `Oficina Numero ${nome}`,
      email: `num_${nome}_${Date.now()}@teste.kambio`,
      papel: "patrao", nomeItem: "Pastilha", custo: 1, preco: 2,
    });
    empresas.push(e.empresaId);
    usuarios.push(e.userId);
    return e;
  }
  type Oficina = Awaited<ReturnType<typeof oficina>>;
  const abrir = async (e: Oficina, status = "em_servico") => {
    const { data, error } = await e.sb.rpc("registrar_os", {
      p_empresa_id: e.empresaId, p_veiculo_id: null, p_cliente_id: null, p_status: status,
      p_total: 0, p_custo_total: 0, p_taxa: 0, p_forma_pagamento: null, p_parcelas: 1,
      p_origem: "manual", p_transcricao: "", p_itens: [],
    });
    expect(error).toBeNull();
    return data as string;
  };
  const ler = async (id: string) =>
    (await admin().from("ordens_servico").select("numero, entregue_em").eq("id", id).single()).data;

  it("simultâneas não repetem, cada oficina tem a sua, apagada não volta e a entrega é datada", async () => {
    const [a, b] = await Promise.all([oficina("a"), oficina("b")]);
    const ids = await Promise.all(Array.from({ length: 6 }, () => abrir(a)));
    const numeros = await Promise.all(ids.map(async (id) => (await ler(id))?.numero as number));
    expect([...numeros].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await ler(await abrir(b)))?.numero).toBe(1);

    const ultima = ids[numeros.indexOf(6)] ?? "";
    await a.sb.from("ordens_servico").delete().eq("id", ultima);
    const nova = await abrir(a);
    expect(await ler(nova)).toEqual({ numero: 7, entregue_em: null });

    // Ninguém troca o número por fora.
    await a.sb.from("ordens_servico").update({ numero: 99 }).eq("id", nova);
    expect((await ler(nova))?.numero).toBe(7);

    await a.sb.rpc("mudar_status_os", { p_os_id: nova, p_status: "entregue" });
    expect((await ler(nova))?.entregue_em).not.toBeNull();
    await a.sb.rpc("mudar_status_os", { p_os_id: nova, p_status: "pronto" });
    expect((await ler(nova))?.entregue_em).toBeNull();
  });

  it("só o patrão edita telefone e garantia; o funcionário vê o número pela view", async () => {
    const e = await oficina("c");
    const id = await abrir(e);
    for (const papel of ["funcionario", "gerente"]) {
      const u = await criarUsuarioLogado(`num_${papel}_${Date.now()}@teste.kambio`);
      usuarios.push(u.id);
      await admin().from("membros").insert({ usuario_id: u.id, empresa_id: e.empresaId, papel, ativo: true });
      const r = await u.sb.from("empresas").update({ telefone: "1100000000" }).eq("id", e.empresaId).select("id");
      expect(r.data ?? []).toEqual([]);
      const v = await u.sb.from("vw_ordens_funcionario").select("numero").eq("id", id).single();
      expect(v.data?.numero).toBe(1);
      expect((await u.sb.from("os_contadores").select("*")).data ?? []).toEqual([]);
    }
    const ok = await e.sb.from("empresas").update({ telefone: "17936189694", garantia_dias: 90 }).eq("id", e.empresaId).select("telefone, garantia_dias").single();
    expect(ok.data).toEqual({ telefone: "17936189694", garantia_dias: 90 });
  });
});
