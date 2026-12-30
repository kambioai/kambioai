import { afterAll, describe, expect, it } from "vitest";

import { lerOSParaDocumento } from "@/server/documento-os";

import { admin, criarEmpresaComUsuario, limpar, temSupabase } from "./apoio-supabase";

// PLAN-11 Fase 1 (migração 0052) contra o banco: preço da venda não muda com o
// catálogo, tipo gravado, isolamento e nada de custo pro funcionário.
const d = temSupabase ? describe : describe.skip;

d("documento da OS (banco)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  async function cenario(papel: "patrao" | "funcionario") {
    const e = await criarEmpresaComUsuario({
      nomeEmpresa: `Oficina Documento ${papel}`,
      email: `doc_${papel}_${Date.now()}@teste.kambio`,
      papel,
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 10000,
    });
    empresas.push(e.empresaId);
    usuarios.push(e.userId);
    return e;
  }

  const base = {
    p_veiculo_id: null,
    p_cliente_id: null,
    p_status: "entregue",
    p_custo_total: 6000,
    p_taxa: 0,
    p_forma_pagamento: "pix",
    p_parcelas: 1,
    p_origem: "voz",
    p_transcricao: "",
  };

  it("reajuste no catálogo não muda a OS antiga; total e tipos são os salvos", async () => {
    const a = admin();
    const p = await cenario("patrao");
    const { data: osId, error } = await p.sb.rpc("registrar_os", {
      ...base,
      p_empresa_id: p.empresaId,
      p_total: 18000,
      p_itens: [
        // tipo errado de propósito: vale o do catálogo
        { item_id: p.itemId, descricao: "Pastilha", quantidade: 1, preco: 10000, custo: 6000, tipo: "servico" },
        { item_id: null, descricao: "Solda", quantidade: 1, preco: 9000, custo: 0, tipo: "servico" },
        { item_id: null, descricao: "Avulso", quantidade: 1, preco: 1000, custo: 0 },
      ],
    });
    expect(error).toBeNull();

    await a.from("catalogo_itens").update({ preco: 99900 }).eq("id", p.itemId);
    // Update do servidor (sem usuário) não pode regravar o preço da venda.
    await a.from("os_itens").update({ descricao: "Pastilha dianteira" }).eq("os_id", osId).eq("item_id", p.itemId);

    const doc = await lerOSParaDocumento(osId as string, p.empresaId);
    const porNome = new Map(doc?.itens.map((i) => [i.descricao, i]));
    expect(porNome.get("Pastilha dianteira")).toMatchObject({ precoCentavos: 10000, tipo: "produto" });
    expect(porNome.get("Solda")?.tipo).toBe("servico");
    expect(porNome.get("Avulso")?.tipo).toBeNull();
    expect(doc?.totalCentavos).toBe(18000);

    // Editar grava o tipo também.
    const ed = await p.sb.rpc("atualizar_os", {
      p_os_id: osId,
      p_empresa_id: p.empresaId,
      p_veiculo_id: null,
      p_cliente_id: null,
      p_status: "entregue",
      p_total: 1000,
      p_custo_total: 0,
      p_taxa: 0,
      p_forma_pagamento: "pix",
      p_parcelas: 1,
      p_itens: [{ item_id: null, descricao: "Avulso", quantidade: 1, preco: 1000, custo: 0, tipo: "produto" }],
    });
    expect(ed.error).toBeNull();
    const editada = await lerOSParaDocumento(osId as string, p.empresaId);
    expect(editada?.itens.map((i) => i.tipo)).toEqual(["produto"]);
  });

  it("funcionário: preço oficial da PEÇA, sem custo no documento, e outra empresa não lê", async () => {
    const a = admin();
    const f = await cenario("funcionario");
    const { data: v } = await a
      .from("catalogo_variantes")
      .insert({
        item_id: f.itemId, marca: "Chevrolet", modelo: "Onix", codigo: "ONX",
        custo: 8000, preco: 16000, estoque: 5, estoque_minimo: 1, empresa_id: f.empresaId,
      })
      .select("id")
      .single();
    const { data: osId, error } = await f.sb.rpc("registrar_os", {
      ...base,
      p_empresa_id: f.empresaId,
      p_total: 16000,
      // preço falado pelo funcionário é ignorado
      p_itens: [{ item_id: f.itemId, variante_id: v?.id, descricao: "Pastilha", quantidade: 1, preco: 1, custo: 1 }],
    });
    expect(error).toBeNull();

    const doc = await lerOSParaDocumento(osId as string, f.empresaId);
    expect(doc?.itens[0]).toMatchObject({ precoCentavos: 16000, codigo: "ONX", tipo: "produto" });
    expect(JSON.stringify(doc).toLowerCase()).not.toMatch(/custo|taxa|lucro/);

    const outra = await cenario("patrao");
    expect(await lerOSParaDocumento(osId as string, outra.empresaId)).toBeNull();

    // A view do funcionário traz o tipo e continua sem custo.
    const view = await f.sb.from("vw_os_itens_funcionario").select("*").eq("os_id", osId);
    expect(view.data?.[0]).toHaveProperty("tipo", "produto");
    expect(view.data?.[0]).not.toHaveProperty("custo");
  });
});
