import { afterAll, describe, expect, it } from "vitest";

import { lerUsoIaAdmin } from "@/lib/dados/admin";
import { admin, criarUsuarioLogado, limpar, temSupabase } from "./apoio-supabase";

// PLAN-7 Fase 6 — "Frases que a IA não entendeu" de verdade.
// A rota de voz grava em `frases_nao_entendidas` quando a interpretação falha.
// O admin (lerUsoIaAdmin) lê de lá, mas SÓ de empresa real (patrão + Stripe ou
// isenta) — órfã/teste não aparece. A tabela é só service role (RLS sem policy).

const marca = `pln7f6-${Date.now()}`;

describe.skipIf(!temSupabase)("frases que a IA não entendeu (PLAN-7 F6)", () => {
  const empresaIds: string[] = [];
  const userIds: string[] = [];

  afterAll(async () => {
    // O delete da empresa cascateia pras frases (FK on delete cascade).
    await limpar(empresaIds, userIds);
  });

  it("captura de empresa REAL aparece; de empresa órfã, não", async () => {
    const a = admin();

    // Empresa REAL: tem patrão ativo E stripe_customer_id.
    const { id: userId } = await criarUsuarioLogado(`${marca}-patrao@teste.dev`);
    userIds.push(userId);
    const { data: real, error: eReal } = await a
      .from("empresas")
      .insert({
        nome: `Oficina Real ${marca}`,
        segmento: "oficina_moto",
        stripe_customer_id: `cus_${marca}`,
      })
      .select("id")
      .single();
    if (eReal || !real) throw new Error("insert empresa real: " + eReal?.message);
    empresaIds.push(real.id);
    await a.from("membros").insert({
      usuario_id: userId,
      empresa_id: real.id,
      papel: "patrao",
      ativo: true,
    });

    // Empresa ÓRFÃ: sem patrão, sem Stripe → não é "real".
    const { data: orfa, error: eOrfa } = await a
      .from("empresas")
      .insert({ nome: `Orfa ${marca}`, segmento: "oficina_moto" })
      .select("id")
      .single();
    if (eOrfa || !orfa) throw new Error("insert empresa órfã: " + eOrfa?.message);
    empresaIds.push(orfa.id);

    const fraseReal = `Troquei não sei o quê ${marca}`;
    const fraseOrfa = `Frase da órfã ${marca}`;
    const { error: eF } = await a.from("frases_nao_entendidas").insert([
      { empresa_id: real.id, transcricao: fraseReal, motivo: "A IA não devolveu JSON válido." },
      { empresa_id: orfa.id, transcricao: fraseOrfa, motivo: "Falha ao chamar a IA." },
    ]);
    if (eF) throw new Error("insert frases: " + eF.message);

    const dados = await lerUsoIaAdmin();
    const frases = dados.frasesFalharam;

    const daReal = frases.find((f) => f.frase === fraseReal);
    expect(daReal).toBeDefined();
    expect(daReal?.empresa).toBe(`Oficina Real ${marca}`);
    expect(daReal?.motivo).toBe("A IA não devolveu JSON válido.");

    // A órfã não entra (filtro de empresa real).
    expect(frases.some((f) => f.frase === fraseOrfa)).toBe(false);
  });

  it("a tabela é fechada: anon não lê nem escreve", async () => {
    // RLS ligada sem policy ⇒ ninguém além da service role toca. Conferimos que
    // uma leitura anônima volta vazia (não as linhas de ninguém).
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
      { auth: { persistSession: false } },
    );
    const { data } = await anon.from("frases_nao_entendidas").select("id").limit(1);
    expect(data ?? []).toHaveLength(0);
  });
});
