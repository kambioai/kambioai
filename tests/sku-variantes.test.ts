import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-4 Fase 1 — controle de peças por aplicação (SKU).
// Garante: (1) o toggle nasce DESLIGADO; (2) variantes isoladas por empresa
// (RLS); (3) funcionário não lê a tabela-base e a view não traz `custo`.
const d = temSupabase ? describe : describe.skip;

d("SKU: variantes de catálogo", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("empresa nova nasce com sku_ativo = false", async () => {
    const a = admin();
    const { data, error } = await a
      .from("empresas")
      .insert({ nome: "Oficina SKU Default", segmento: "mecanica" })
      .select("id, sku_ativo")
      .single();
    expect(error).toBeNull();
    expect(data?.sku_ativo).toBe(false);
    if (data) empresas.push(data.id);
  });

  it("isola variantes entre empresas (RLS só-patrão)", async () => {
    const ts = Date.now();
    const a = admin();

    const pa = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina A",
      email: `sku_a_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(pa.empresaId);
    usuarios.push(pa.userId);

    const pb = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina B",
      email: `sku_b_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(pb.empresaId);
    usuarios.push(pb.userId);

    // Variante só na empresa A (via service role).
    const { error: eVar } = await a.from("catalogo_variantes").insert({
      item_id: pa.itemId,
      marca: "Chevrolet",
      modelo: "Onix",
      ano_de: 2012,
      ano_ate: 2012,
      codigo: "ONX-2012-PF",
      custo: 8000,
      preco: 15000,
      estoque: 3,
      estoque_minimo: 1,
      empresa_id: pa.empresaId,
    });
    expect(eVar).toBeNull();

    // Patrão A vê a própria variante; patrão B não vê nenhuma.
    const vistoA = await pa.sb.from("catalogo_variantes").select("id, codigo");
    expect(vistoA.data ?? []).toHaveLength(1);
    expect(vistoA.data?.[0]?.codigo).toBe("ONX-2012-PF");

    const vistoB = await pb.sb.from("catalogo_variantes").select("id");
    expect(vistoB.data ?? []).toHaveLength(0);
  });

  it("funcionário não lê a tabela-base e a view não traz custo", async () => {
    const ts = Date.now();
    const a = admin();

    const f = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Func SKU",
      email: `sku_func_${ts}@teste.kambio`,
      papel: "funcionario",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(f.empresaId);
    usuarios.push(f.userId);

    const { error: eVar } = await a.from("catalogo_variantes").insert({
      item_id: f.itemId,
      marca: "Chevrolet",
      modelo: "Onix",
      ano_de: 2013,
      ano_ate: 2013,
      codigo: "ONX-2013-PF",
      custo: 9000,
      preco: 16000,
      estoque: 2,
      estoque_minimo: 1,
      empresa_id: f.empresaId,
    });
    expect(eVar).toBeNull();

    // Tabela-base: funcionário não enxerga nada (RLS só-patrão).
    const base = await f.sb.from("catalogo_variantes").select("*");
    expect(base.data ?? []).toHaveLength(0);

    // View do funcionário: vê a variante com preço/código, SEM custo.
    const view = await f.sb
      .from("vw_catalogo_variantes_funcionario")
      .select("*");
    expect(view.error).toBeNull();
    expect(view.data).toHaveLength(1);
    const v = view.data?.[0] ?? {};
    expect(v).toHaveProperty("preco");
    expect(v).toHaveProperty("codigo");
    expect(v).not.toHaveProperty("custo");
  });

  it("funcionário cadastra e edita SKU via RPC sem tocar no custo", async () => {
    const ts = Date.now();
    const a = admin();

    const f = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Func Escreve",
      email: `sku_func_rpc_${ts}@teste.kambio`,
      papel: "funcionario",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(f.empresaId);
    usuarios.push(f.userId);

    // Funcionário CRIA a variante (como ele mesmo, pelo RPC).
    const criado = await f.sb.rpc("salvar_variante_funcionario", {
      p_id: null,
      p_item_id: f.itemId,
      p_marca: "Chevrolet",
      p_modelo: "Onix",
      p_ano_de: 2014,
      p_ano_ate: 2014,
      p_motor_versao: null,
      p_codigo: "X-2014",
      p_preco: 16000,
      p_estoque: 5,
      p_estoque_minimo: 1,
    });
    expect(criado.error).toBeNull();
    const novoId = criado.data as string;
    expect(typeof novoId).toBe("string");

    // Nasce com custo 0 (o funcionário não setou) e o preço que ele informou.
    const base1 = await a
      .from("catalogo_variantes")
      .select("custo, preco")
      .eq("id", novoId)
      .single();
    expect(base1.data?.custo).toBe(0);
    expect(base1.data?.preco).toBe(16000);

    // Patrão define o custo depois; funcionário edita o preço → custo PRESERVADO.
    await a.from("catalogo_variantes").update({ custo: 9000 }).eq("id", novoId);
    const editado = await f.sb.rpc("salvar_variante_funcionario", {
      p_id: novoId,
      p_item_id: f.itemId,
      p_marca: "Chevrolet",
      p_modelo: "Onix",
      p_ano_de: 2014,
      p_ano_ate: 2014,
      p_motor_versao: null,
      p_codigo: "X-2014",
      p_preco: 17000,
      p_estoque: 4,
      p_estoque_minimo: 1,
    });
    expect(editado.error).toBeNull();

    const base2 = await a
      .from("catalogo_variantes")
      .select("custo, preco")
      .eq("id", novoId)
      .single();
    expect(base2.data?.custo).toBe(9000); // preservado
    expect(base2.data?.preco).toBe(17000); // atualizado
  });

  it("registrar_os baixa o estoque da VARIANTE, não do item genérico", async () => {
    const ts = Date.now();
    const a = admin();

    const p = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Baixa SKU",
      email: `sku_baixa_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);

    // item genérico nasce com estoque 10 (helper); variante com estoque 5.
    const { data: v } = await a
      .from("catalogo_variantes")
      .insert({
        item_id: p.itemId,
        marca: "Chevrolet",
        modelo: "Onix",
        ano_de: 2012,
        ano_ate: 2012,
        codigo: "BX-2012",
        custo: 8000,
        preco: 16000,
        estoque: 5,
        estoque_minimo: 1,
        empresa_id: p.empresaId,
      })
      .select("id")
      .single();
    const varId = v?.id as string;

    // OS com a variante (quantidade 2) — como o patrão, pelo RPC transacional.
    const { error } = await p.sb.rpc("registrar_os", {
      p_empresa_id: p.empresaId,
      p_veiculo_id: null as unknown as string,
      p_cliente_id: null as unknown as string,
      p_status: "entregue",
      p_total: 32000,
      p_custo_total: 16000,
      p_taxa: 0,
      p_forma_pagamento: "pix",
      p_parcelas: 1,
      p_origem: "voz",
      p_transcricao: "",
      p_itens: [
        {
          item_id: p.itemId,
          variante_id: varId,
          descricao: "Pastilha",
          quantidade: 2,
          preco: 16000,
          custo: 8000,
        },
      ],
    });
    expect(error).toBeNull();

    // Variante baixou 2 (5 → 3); o item genérico fica intacto (10).
    const varAfter = await a
      .from("catalogo_variantes")
      .select("estoque")
      .eq("id", varId)
      .single();
    expect(varAfter.data?.estoque).toBe(3);
    const itemAfter = await a
      .from("catalogo_itens")
      .select("estoque")
      .eq("id", p.itemId)
      .single();
    expect(itemAfter.data?.estoque).toBe(10);

    // A OS guardou qual variante foi usada.
    const osItem = await a
      .from("os_itens")
      .select("variante_id")
      .eq("empresa_id", p.empresaId)
      .limit(1)
      .single();
    expect(osItem.data?.variante_id).toBe(varId);
  });

  it("atualizar_os estorna a variante antiga e baixa a nova", async () => {
    const ts = Date.now();
    const a = admin();

    const p = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Editar SKU",
      email: `sku_editar_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha",
      custo: 6000,
      preco: 13000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);

    const base = {
      item_id: p.itemId,
      marca: "Chevrolet",
      modelo: "Onix",
      estoque: 5,
      estoque_minimo: 1,
      empresa_id: p.empresaId,
    };
    const { data: vA } = await a
      .from("catalogo_variantes")
      .insert({ ...base, ano_de: 2012, ano_ate: 2012, codigo: "A", custo: 8000, preco: 16000 })
      .select("id")
      .single();
    const { data: vB } = await a
      .from("catalogo_variantes")
      .insert({ ...base, ano_de: 2013, ano_ate: 2013, codigo: "B", custo: 9000, preco: 17000 })
      .select("id")
      .single();
    const idA = vA?.id as string;
    const idB = vB?.id as string;

    // OS inicial: variante A, quantidade 1 (A: 5 → 4).
    const criada = await p.sb.rpc("registrar_os", {
      p_empresa_id: p.empresaId,
      p_veiculo_id: null as unknown as string,
      p_cliente_id: null as unknown as string,
      p_status: "entregue",
      p_total: 16000,
      p_custo_total: 8000,
      p_taxa: 0,
      p_forma_pagamento: "pix",
      p_parcelas: 1,
      p_origem: "voz",
      p_transcricao: "",
      p_itens: [
        { item_id: p.itemId, variante_id: idA, descricao: "Pastilha", quantidade: 1, preco: 16000, custo: 8000 },
      ],
    });
    const osId = criada.data as string;

    // Edita: troca pra variante B, quantidade 2.
    const editada = await p.sb.rpc("atualizar_os", {
      p_os_id: osId,
      p_empresa_id: p.empresaId,
      p_veiculo_id: null as unknown as string,
      p_cliente_id: null as unknown as string,
      p_status: "entregue",
      p_total: 34000,
      p_custo_total: 18000,
      p_taxa: 0,
      p_forma_pagamento: "pix",
      p_parcelas: 1,
      p_itens: [
        { item_id: p.itemId, variante_id: idB, descricao: "Pastilha", quantidade: 2, preco: 17000, custo: 9000 },
      ],
    });
    expect(editada.error).toBeNull();

    // A voltou pra 5 (estorno de 1); B baixou 2 (5 → 3).
    const eA = await a.from("catalogo_variantes").select("estoque").eq("id", idA).single();
    const eB = await a.from("catalogo_variantes").select("estoque").eq("id", idB).single();
    expect(eA.data?.estoque).toBe(5);
    expect(eB.data?.estoque).toBe(3);

    // Total da OS atualizado (reflete no painel) e a nova variante guardada.
    const os = await a
      .from("ordens_servico")
      .select("total")
      .eq("id", osId)
      .single();
    expect(os.data?.total).toBe(34000);
    const oi = await a
      .from("os_itens")
      .select("variante_id")
      .eq("os_id", osId)
      .single();
    expect(oi.data?.variante_id).toBe(idB);
  });
});
