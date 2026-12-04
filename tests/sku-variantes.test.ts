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
});
