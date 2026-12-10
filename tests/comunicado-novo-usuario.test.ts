import { afterAll, describe, expect, it } from "vitest";

import { admin, criarUsuarioLogado, limpar, temSupabase } from "./apoio-supabase";

// PLAN-7 Fase 8 — um comunicado enviado NÃO aparece pra quem criou a conta
// DEPOIS do envio. A regra mora na RLS `comunicados_select_membro` (migração
// 0042: m.criado_em <= comunicados.enviado_em). Ao reenviar (enviado_em = agora),
// quem entrou depois do 1º envio passa a ver. Testa com clientes autenticados.

const marca = `pln7f8-${Date.now()}`;
const H = 3_600_000;

describe.skipIf(!temSupabase)("comunicado só pra quem já era usuário (PLAN-7 F8)", () => {
  const empresaIds: string[] = [];
  const userIds: string[] = [];
  let comunicadoId = "";

  afterAll(async () => {
    if (comunicadoId) await admin().from("comunicados").delete().eq("id", comunicadoId);
    await limpar(empresaIds, userIds);
  });

  it("antigo vê, novo não; ao reenviar, o novo passa a ver", async () => {
    const a = admin();
    const agora = Date.now();

    // Empresa ativa.
    const { data: emp, error: eEmp } = await a
      .from("empresas")
      .insert({
        nome: `Oficina ${marca}`,
        segmento: "oficina_moto",
        status_assinatura: "ativa",
      })
      .select("id")
      .single();
    if (eEmp || !emp) throw new Error("insert empresa: " + eEmp?.message);
    empresaIds.push(emp.id);

    // Usuário ANTIGO (criado 48h atrás) e NOVO (criado 1h atrás).
    const antigo = await criarUsuarioLogado(`${marca}-antigo@teste.dev`);
    const novo = await criarUsuarioLogado(`${marca}-novo@teste.dev`);
    userIds.push(antigo.id, novo.id);

    const { error: eM } = await a.from("membros").insert([
      {
        usuario_id: antigo.id,
        empresa_id: emp.id,
        papel: "patrao",
        ativo: true,
        criado_em: new Date(agora - 48 * H).toISOString(),
      },
      {
        usuario_id: novo.id,
        empresa_id: emp.id,
        papel: "funcionario",
        ativo: true,
        criado_em: new Date(agora - 1 * H).toISOString(),
      },
    ]);
    if (eM) throw new Error("insert membros: " + eM.message);

    // Comunicado enviado 24h atrás (entre a criação do antigo e a do novo).
    const { data: com, error: eC } = await a
      .from("comunicados")
      .insert({
        titulo: `Aviso ${marca}`,
        corpo: "Mensagem de teste",
        publico: "todas",
        status: "enviado",
        alcance: 0,
        enviado_em: new Date(agora - 24 * H).toISOString(),
      })
      .select("id")
      .single();
    if (eC || !com) throw new Error("insert comunicado: " + eC?.message);
    comunicadoId = com.id;

    // ANTIGO (criado antes do envio) VÊ.
    const vistoAntigo = await antigo.sb
      .from("comunicados")
      .select("id")
      .eq("id", comunicadoId);
    expect((vistoAntigo.data ?? []).length).toBe(1);

    // NOVO (criado depois do envio) NÃO vê.
    const vistoNovo1 = await novo.sb
      .from("comunicados")
      .select("id")
      .eq("id", comunicadoId);
    expect((vistoNovo1.data ?? []).length).toBe(0);

    // Reenviar: enviado_em = agora → o novo (criado antes de agora) passa a ver.
    await a
      .from("comunicados")
      .update({ enviado_em: new Date(agora).toISOString() })
      .eq("id", comunicadoId);

    const vistoNovo2 = await novo.sb
      .from("comunicados")
      .select("id")
      .eq("id", comunicadoId);
    expect((vistoNovo2.data ?? []).length).toBe(1);
  });
});
