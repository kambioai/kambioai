import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  criarUsuarioLogado,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-8 Fase 4 — gravação da importação ponta a ponta (RPC importar_catalogo).
// Garante no BANCO: (1) grava produto + serviço + variante numa transação;
// (2) item repetido é ignorado e reportado; (3) variante liga o SKU;
// (4) funcionário é BARRADO (a planilha tem custo).
const d = temSupabase ? describe : describe.skip;

d("Importação de catálogo (RPC)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("grava itens, ignora repetido e liga o SKU", async () => {
    const ts = Date.now();
    const a = admin();
    const p = await criarEmpresaComUsuario({
      nomeEmpresa: `Imp ${ts}`,
      email: `imp_patrao_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Filtro de óleo", // item que JÁ existe
      custo: 1000,
      preco: 2000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);

    const { data, error } = await p.sb.rpc("importar_catalogo", {
      p_itens: [
        {
          nome: "Vela de ignição",
          tipo: "produto",
          custo: 1500,
          preco: 3500,
          estoque: 20,
          estoque_minimo: 4,
          variantes: [],
        },
        {
          nome: "Troca de correia",
          tipo: "servico",
          custo: 0,
          preco: 35000,
          estoque: 0,
          estoque_minimo: 0,
          variantes: [],
        },
        {
          nome: "Filtro de óleo", // repetido → ignora
          tipo: "produto",
          custo: 9999,
          preco: 9999,
          estoque: 1,
          estoque_minimo: 1,
          variantes: [],
        },
        {
          nome: "Amortecedor dianteiro",
          tipo: "produto",
          custo: 18000,
          preco: 32000,
          estoque: 4,
          estoque_minimo: 1,
          variantes: [
            {
              marca: "Cofap",
              modelo: "Palio",
              ano_de: 2012,
              ano_ate: 2017,
              motor_versao: "1.4",
              codigo: "CF2211",
              custo: 18000,
              preco: 32000,
              estoque: 4,
              estoque_minimo: 1,
            },
          ],
        },
      ],
    });

    expect(error).toBeNull();
    const r = data as {
      inseridos: number;
      ignorados: number;
      variantes: number;
      ignorados_nomes: string[];
    };
    expect(r.inseridos).toBe(3);
    expect(r.ignorados).toBe(1);
    expect(r.variantes).toBe(1);
    expect(r.ignorados_nomes).toContain("Filtro de óleo");

    // Confere no banco (service role): os itens novos existem; o repetido
    // manteve o preço antigo (não sobrescreveu); o SKU ligou.
    const { data: itens } = await a
      .from("catalogo_itens")
      .select("nome, tipo, custo, preco")
      .eq("empresa_id", p.empresaId)
      .order("nome");
    const porNome = new Map((itens ?? []).map((i) => [i.nome, i]));
    expect(porNome.get("Vela de ignição")?.custo).toBe(1500);
    expect(porNome.get("Troca de correia")?.tipo).toBe("servico");
    expect(porNome.get("Filtro de óleo")?.preco).toBe(2000); // não mudou

    const { data: emp } = await a
      .from("empresas")
      .select("sku_ativo")
      .eq("id", p.empresaId)
      .single();
    expect(emp?.sku_ativo).toBe(true);

    const { data: vars } = await a
      .from("catalogo_variantes")
      .select("codigo")
      .eq("empresa_id", p.empresaId);
    expect(vars?.some((v) => v.codigo === "CF2211")).toBe(true);
  });

  it("barra o funcionário (planilha tem custo)", async () => {
    const ts = Date.now();
    const a = admin();
    const p = await criarEmpresaComUsuario({
      nomeEmpresa: `ImpFunc ${ts}`,
      email: `imp_patrao2_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item base",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);

    // Funcionário ativo na MESMA empresa.
    const func = await criarUsuarioLogado(`imp_func_${ts}@teste.kambio`);
    usuarios.push(func.id);
    await a.from("membros").insert({
      usuario_id: func.id,
      empresa_id: p.empresaId,
      papel: "funcionario",
      ativo: true,
    });

    const { error } = await func.sb.rpc("importar_catalogo", {
      p_itens: [
        {
          nome: "Peça proibida",
          tipo: "produto",
          custo: 5000,
          preco: 9000,
          estoque: 1,
          estoque_minimo: 0,
          variantes: [],
        },
      ],
    });
    expect(error).not.toBeNull();

    // Nada gravou.
    const { data: itens } = await a
      .from("catalogo_itens")
      .select("nome")
      .eq("empresa_id", p.empresaId)
      .eq("nome", "Peça proibida");
    expect(itens ?? []).toHaveLength(0);
  });
});
