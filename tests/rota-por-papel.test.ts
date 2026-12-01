import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

import { rotaPorPapel } from "@/lib/auth/rota-por-papel";

// Mock mínimo do cliente Supabase: só o que rotaPorPapel usa
// (auth.getUser + from(tabela).select().eq()....maybeSingle()).
interface Construtor {
  select: () => Construtor;
  eq: () => Construtor;
  limit: () => Construtor;
  maybeSingle: () => Promise<{ data: unknown }>;
}

function construtor(resultado: unknown): Construtor {
  const b: Construtor = {
    select: () => b,
    eq: () => b,
    limit: () => b,
    maybeSingle: async () => ({ data: resultado }),
  };
  return b;
}

function fakeSb(opts: {
  user?: { id: string } | null;
  admin?: unknown;
  membro?: unknown;
}): SupabaseClient {
  const fake = {
    auth: {
      getUser: async () => ({ data: { user: opts.user ?? null } }),
    },
    from: (tabela: string) =>
      construtor(
        tabela === "admins"
          ? (opts.admin ?? null)
          : tabela === "membros"
            ? (opts.membro ?? null)
            : null,
      ),
  };
  return fake as unknown as SupabaseClient;
}

describe("rotaPorPapel", () => {
  it("sem usuário logado → login", async () => {
    expect(await rotaPorPapel(fakeSb({ user: null }))).toBe("/entrar");
  });

  it("admin do SaaS → painel admin", async () => {
    const sb = fakeSb({ user: { id: "u1" }, admin: { usuario_id: "u1" } });
    expect(await rotaPorPapel(sb)).toBe("/admin/visao-geral");
  });

  it("patrão com vínculo → painel do patrão", async () => {
    const sb = fakeSb({ user: { id: "u1" }, membro: { papel: "patrao" } });
    expect(await rotaPorPapel(sb)).toBe("/patrao/painel");
  });

  it("funcionário com vínculo → pátio", async () => {
    const sb = fakeSb({ user: { id: "u1" }, membro: { papel: "funcionario" } });
    expect(await rotaPorPapel(sb)).toBe("/funcionario/patio");
  });

  // Regressão da P1: conta nova logada SEM vínculo (ainda não criou a oficina)
  // precisa ir pro onboarding — nunca de volta pro login (isso virava loop).
  it("logado sem vínculo → onboarding, não login", async () => {
    const sb = fakeSb({ user: { id: "u1" }, membro: null, admin: null });
    expect(await rotaPorPapel(sb)).toBe("/comecar");
  });
});
