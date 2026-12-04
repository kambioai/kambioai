import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-4 Fase 2e: o funcionário muda status e entrega/recebe a OS. O UPDATE
// direto era barrado pela RLS (SELECT só-patrão em ordens_servico) — agora vai
// por RPC SECURITY DEFINER. Estes testes travam que PERSISTE no banco.
const d = temSupabase ? describe : describe.skip;

d("status/entrega pelo funcionário (RPC)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("muda o status (persiste) e entrega calculando a taxa", async () => {
    const ts = Date.now();
    const a = admin();

    const f = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Status",
      email: `status_${ts}@teste.kambio`,
      papel: "funcionario",
      nomeItem: "X",
      custo: 1,
      preco: 1,
    });
    empresas.push(f.empresaId);
    usuarios.push(f.userId);

    // Taxa de crédito 2x = 5% (via admin — o funcionário não lê taxas).
    await a.from("taxas_pagamento").insert({
      forma: "credito",
      parcelas: 2,
      percentual: 5,
      empresa_id: f.empresaId,
    });

    // OS autorada pelo funcionário, total 10000, status orçamento.
    const { data: os } = await a
      .from("ordens_servico")
      .insert({
        status: "orcamento",
        total: 10000,
        autor_id: f.userId,
        empresa_id: f.empresaId,
      })
      .select("id")
      .single();
    const osId = os?.id as string;

    // 1) Muda status → em_servico (antes dava 0 linhas em silêncio).
    const m = await f.sb.rpc("mudar_status_os", {
      p_os_id: osId,
      p_status: "em_servico",
    });
    expect(m.error).toBeNull();
    const s1 = await a
      .from("ordens_servico")
      .select("status")
      .eq("id", osId)
      .single();
    expect(s1.data?.status).toBe("em_servico");

    // 2) Entrega no crédito 2x → entregue, forma gravada, taxa = 5% de 10000.
    const e = await f.sb.rpc("entregar_os", {
      p_os_id: osId,
      p_forma: "credito",
      p_parcelas: 2,
    });
    expect(e.error).toBeNull();
    expect(e.data).toBe(10000); // devolve o total

    const s2 = await a
      .from("ordens_servico")
      .select("status, forma_pagamento, parcelas, taxa")
      .eq("id", osId)
      .single();
    expect(s2.data?.status).toBe("entregue");
    expect(s2.data?.forma_pagamento).toBe("credito");
    expect(s2.data?.parcelas).toBe(2);
    expect(s2.data?.taxa).toBe(500); // 5% de 10000
  });

  it("não deixa mudar status de OS de outra empresa", async () => {
    const ts = Date.now();
    const a = admin();

    const f = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina F",
      email: `status_f_${ts}@teste.kambio`,
      papel: "funcionario",
      nomeItem: "X",
      custo: 1,
      preco: 1,
    });
    empresas.push(f.empresaId);
    usuarios.push(f.userId);

    // OS de OUTRA empresa (sem membro deste funcionário).
    const { data: outra } = await a
      .from("empresas")
      .insert({ nome: "Outra", segmento: "mecanica" })
      .select("id")
      .single();
    empresas.push(outra?.id as string);
    const { data: os } = await a
      .from("ordens_servico")
      .insert({ status: "orcamento", empresa_id: outra?.id })
      .select("id")
      .single();

    const m = await f.sb.rpc("mudar_status_os", {
      p_os_id: os?.id as string,
      p_status: "entregue",
    });
    expect(m.error).not.toBeNull(); // sem permissão

    const depois = await a
      .from("ordens_servico")
      .select("status")
      .eq("id", os?.id as string)
      .single();
    expect(depois.data?.status).toBe("orcamento");
  });
});
