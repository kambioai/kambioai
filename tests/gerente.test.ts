import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  criarUsuarioLogado,
  limpar,
  temSupabase,
} from "./apoio-supabase";
import type { Database } from "@/types/supabase";

type LinhaHist = Database["public"]["Functions"]["historico_os"]["Returns"][number];

// PLAN-5 Fase 6 — papel GERENTE, o ponto mais sensível do multi-tenant.
// Garantias testadas NO BANCO (RLS), não na tela:
//  - o gerente VÊ dinheiro da PRÓPRIA empresa (custo/lucro/OS/custos/taxas/histórico);
//  - o gerente NÃO edita custos/taxas, NÃO exclui a empresa, NÃO edita o cadastro;
//  - o gerente gerencia FUNCIONÁRIO, mas não mexe em gerente/patrão nem promove a gerente;
//  - duas empresas continuam ISOLADAS (gerente de A não vê nada de B);
//  - o FUNCIONÁRIO continua sem ver dinheiro (as portas novas são só pro gestor).
const d = temSupabase ? describe : describe.skip;

d("Papel gerente (RLS)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("gerente vê dinheiro da própria empresa; funcionário não; outra empresa isolada", async () => {
    const ts = Date.now();
    const a = admin();

    // Empresa A: patrão + item (custo 1000 / preço 2000).
    const patrao = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Gerente",
      email: `ger_p_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(patrao.empresaId);
    usuarios.push(patrao.userId);

    // Gerente e funcionário na MESMA empresa.
    const gerente = await criarUsuarioLogado(`ger_g_${ts}@teste.kambio`);
    usuarios.push(gerente.id);
    const { data: memGer, error: eGer } = await a
      .from("membros")
      .insert({
        usuario_id: gerente.id,
        empresa_id: patrao.empresaId,
        papel: "gerente",
        ativo: true,
      })
      .select("id")
      .single();
    expect(eGer).toBeNull();

    const func = await criarUsuarioLogado(`ger_f_${ts}@teste.kambio`);
    usuarios.push(func.id);
    const { data: memFunc, error: eFun } = await a
      .from("membros")
      .insert({
        usuario_id: func.id,
        empresa_id: patrao.empresaId,
        papel: "funcionario",
        ativo: true,
      })
      .select("id")
      .single();
    expect(eFun).toBeNull();
    const funcMembroId = memFunc?.id ?? "";

    // OS + custos fixos + taxa na empresa A (via service role).
    const { data: os } = await a
      .from("ordens_servico")
      .insert({
        empresa_id: patrao.empresaId,
        status: "entregue",
        total: 35000,
        custo_total: 12000,
        taxa: 500,
      })
      .select("id")
      .single();
    const osId = os?.id ?? "";
    await a.from("custos_fixos").insert({
      nome: "Aluguel",
      valor: 150000,
      empresa_id: patrao.empresaId,
    });
    await a.from("taxas_pagamento").insert({
      forma: "credito",
      parcelas: 1,
      percentual: 3.5,
      empresa_id: patrao.empresaId,
    });

    // Empresa B (isolamento).
    const outro = await criarEmpresaComUsuario({
      nomeEmpresa: "Outra Oficina",
      email: `ger_o_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item B",
      custo: 9999,
      preco: 19999,
    });
    empresas.push(outro.empresaId);
    usuarios.push(outro.userId);
    await a.from("ordens_servico").insert({
      empresa_id: outro.empresaId,
      status: "entregue",
      total: 77000,
      custo_total: 33000,
      taxa: 900,
    });

    // ===== 1) Gerente VÊ dinheiro da própria empresa =====
    const { data: cat } = await gerente.sb
      .from("catalogo_itens")
      .select("custo, preco")
      .eq("empresa_id", patrao.empresaId);
    expect(cat?.[0]?.custo).toBe(1000);

    const { data: osGer } = await gerente.sb
      .from("ordens_servico")
      .select("id, total, custo_total, taxa");
    const minha = (osGer ?? []).find((o) => o.id === osId);
    expect(minha?.total).toBe(35000);
    expect(minha?.custo_total).toBe(12000);

    const { data: custosGer } = await gerente.sb
      .from("custos_fixos")
      .select("valor");
    expect((custosGer ?? []).some((c) => c.valor === 150000)).toBe(true);

    const { data: taxasGer } = await gerente.sb
      .from("taxas_pagamento")
      .select("percentual");
    expect((taxasGer ?? []).length).toBeGreaterThan(0);

    const { data: histGer } = await gerente.sb.rpc("historico_os");
    const linhaGer = (histGer ?? []).find(
      (r: LinhaHist) => r.registro_id === osId,
    );
    expect(linhaGer?.total_depois).toBe(35000);
    expect(linhaGer?.custo_depois).toBe(12000);

    // ===== 2) Gerente NÃO edita custos nem taxas =====
    const { error: eInsCusto } = await gerente.sb
      .from("custos_fixos")
      .insert({
        nome: "Hack",
        valor: 1,
        empresa_id: patrao.empresaId,
      });
    expect(eInsCusto).not.toBeNull();

    const { error: eInsTaxa } = await gerente.sb
      .from("taxas_pagamento")
      .insert({
        forma: "debito",
        parcelas: 1,
        percentual: 1,
        empresa_id: patrao.empresaId,
      });
    expect(eInsTaxa).not.toBeNull();

    // ===== 3) Gerente NÃO exclui a empresa nem edita o cadastro =====
    const { error: eExcluir } = await gerente.sb.rpc("excluir_empresa", {
      p_empresa_id: patrao.empresaId,
    });
    expect(eExcluir).not.toBeNull();

    await gerente.sb
      .from("empresas")
      .update({ nome: "Renomeada pelo gerente" })
      .eq("id", patrao.empresaId);
    const { data: empDepois } = await a
      .from("empresas")
      .select("nome")
      .eq("id", patrao.empresaId)
      .single();
    expect(empDepois?.nome).toBe("Oficina Gerente"); // RLS barrou a edição

    // ===== 4) Gerente gerencia FUNCIONÁRIO, não gerente/patrão =====
    // Desativa o funcionário: permitido.
    await gerente.sb
      .from("membros")
      .update({ ativo: false })
      .eq("id", funcMembroId)
      .eq("papel", "funcionario");
    const { data: funcDepois } = await a
      .from("membros")
      .select("ativo")
      .eq("id", funcMembroId)
      .single();
    expect(funcDepois?.ativo).toBe(false);

    // Promover o funcionário a gerente: barrado (with check).
    await gerente.sb
      .from("membros")
      .update({ papel: "gerente" })
      .eq("id", funcMembroId);
    const { data: funcPapel } = await a
      .from("membros")
      .select("papel")
      .eq("id", funcMembroId)
      .single();
    expect(funcPapel?.papel).toBe("funcionario");

    // Mexer no próprio gerente (ou no patrão): barrado — continua ativo.
    await gerente.sb
      .from("membros")
      .update({ ativo: false })
      .eq("id", memGer?.id ?? "");
    const { data: gerDepois } = await a
      .from("membros")
      .select("ativo")
      .eq("id", memGer?.id ?? "")
      .single();
    expect(gerDepois?.ativo).toBe(true);

    // ===== 5) Isolamento: gerente de A não enxerga B =====
    const idsVisiveis = (osGer ?? []).map((o) => o.id);
    expect(idsVisiveis).toContain(osId);
    const { data: catTudo } = await gerente.sb
      .from("catalogo_itens")
      .select("empresa_id");
    expect(
      (catTudo ?? []).every((c) => c.empresa_id === patrao.empresaId),
    ).toBe(true);

    // ===== 6) Funcionário continua SEM dinheiro =====
    // O gerente desativou o funcionário no passo 4; reativa pelo service role só
    // para checar que, ATIVO, ele vê o histórico mas SEM valor/custo (a RPC
    // filtra `ativo = true`, então inativo não enxergaria nada).
    await a
      .from("membros")
      .update({ ativo: true })
      .eq("id", funcMembroId);

    // Base com dinheiro é só do gestor: o funcionário lê 0 linhas na tabela-base.
    const { data: catFunc } = await func.sb
      .from("catalogo_itens")
      .select("custo");
    expect((catFunc ?? []).length).toBe(0);

    const { data: histFunc } = await func.sb.rpc("historico_os");
    const linhaFunc = (histFunc ?? []).find(
      (r: LinhaHist) => r.registro_id === osId,
    );
    expect(linhaFunc?.total_depois).toBeNull();
    expect(linhaFunc?.custo_depois).toBeNull();
  });
});
