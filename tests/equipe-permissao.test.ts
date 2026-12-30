import { beforeEach, describe, expect, it, vi } from "vitest";

import { podeGerenciar } from "@/lib/permissoes/equipe";

// Ações da Equipe com banco e Stripe simulados: papel, empresa, plano e cobrança.
type Linha = Record<string, unknown>;
const estado = vi.hoisted(() => ({
  quem: null as Record<string, unknown> | null,
  plano: "pro",
  membros: [] as Record<string, unknown>[],
  sync: { ok: true } as { ok: boolean; erro?: string },
  cobrancas: 0,
}));

vi.mock("@/lib/permissoes", () => ({ membroAtual: async () => estado.quem }));
vi.mock("@/server/assinatura", () => ({
  sincronizarAssinaturaFuncionarios: async () => {
    estado.cobrancas++;
    return estado.sync;
  },
}));
vi.mock("@/lib/email/cliente", () => ({ enviarEmail: vi.fn(), urlApp: (p: string) => p }));
vi.mock("@/lib/supabase/server", () => ({ criarClienteServidor: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({
  criarClienteServico: () => ({
    from(tabela: string) {
      const filtros: [string, unknown][] = [];
      let mudanca: Linha | null = null;
      const linhas = () =>
        (tabela === "empresas" ? [{ id: "e1", plano: estado.plano }] : estado.membros).filter(
          (l: Linha) => filtros.every(([c, v]) => l[c] === v),
        );
      const q = {
        select: () => q,
        update: (m: Linha) => ((mudanca = m), q),
        eq: (c: string, v: unknown) => (filtros.push([c, v]), q),
        maybeSingle: async () => ({ data: linhas()[0] ?? null }),
        then: (ok: (r: { error: null }) => void) => {
          if (mudanca) for (const l of linhas()) Object.assign(l, mudanca);
          ok({ error: null });
        },
      };
      return q;
    },
  }),
}));

import { alterarPapelMembro, definirAtivoFuncionario } from "@/server/equipe";

const FUNC = "11111111-1111-4111-8111-111111111111";
const GER = "22222222-2222-4222-8222-222222222222";
const DONO = "33333333-3333-4333-8333-333333333333";
const DEFORA = "44444444-4444-4444-8444-444444444444";
const membro = (id: string) => estado.membros.find((m) => m.id === id);
const como = (papel: string) => (estado.quem = { empresaId: "e1", papel, nome: null });

beforeEach(() => {
  como("patrao");
  estado.plano = "pro";
  estado.sync = { ok: true };
  estado.cobrancas = 0;
  estado.membros = [
    { id: FUNC, empresa_id: "e1", papel: "funcionario", ativo: false },
    { id: GER, empresa_id: "e1", papel: "gerente", ativo: true },
    { id: DONO, empresa_id: "e1", papel: "patrao", ativo: true },
    { id: DEFORA, empresa_id: "e2", papel: "funcionario", ativo: false },
  ];
});

describe("equipe pelo servidor", () => {
  it("quem gerencia quem", () => {
    expect(podeGerenciar("patrao", "gerente")).toBe(true);
    expect(podeGerenciar("patrao", "patrao")).toBe(false);
    expect(podeGerenciar("gerente", "funcionario")).toBe(true);
    expect(podeGerenciar("gerente", "gerente")).toBe(false);
    expect(podeGerenciar("funcionario", "funcionario")).toBe(false);
  });

  it("reativar passa pela cobrança; cartão recusado desfaz", async () => {
    expect(await definirAtivoFuncionario(FUNC, true)).toEqual({ ok: true });
    expect(membro(FUNC)?.ativo).toBe(true);
    expect(estado.cobrancas).toBe(1);

    await definirAtivoFuncionario(FUNC, false);
    estado.sync = { ok: false, erro: "Cartão recusado" };
    expect(await definirAtivoFuncionario(FUNC, true)).toEqual({ ok: false, erro: "Cartão recusado" });
    expect(membro(FUNC)?.ativo).toBe(false);
  });

  it("no Básico não reativa, mas desativa", async () => {
    estado.plano = "basico";
    expect((await definirAtivoFuncionario(FUNC, true)).ok).toBe(false);
    expect(membro(FUNC)?.ativo).toBe(false);
    Object.assign(membro(FUNC) ?? {}, { ativo: true });
    expect((await definirAtivoFuncionario(FUNC, false)).ok).toBe(true);
  });

  it("não alcança outra oficina, gerente nem dono; funcionário e visitante não mexem", async () => {
    for (const id of [DEFORA, GER, DONO, "x"]) expect((await definirAtivoFuncionario(id, true)).ok).toBe(false);
    expect(membro(DEFORA)?.ativo).toBe(false);
    como("gerente");
    expect((await definirAtivoFuncionario(FUNC, true)).ok).toBe(true);
    como("funcionario");
    expect((await definirAtivoFuncionario(FUNC, false)).ok).toBe(false);
    estado.quem = null;
    expect((await definirAtivoFuncionario(FUNC, false)).ok).toBe(false);
  });

  it("só o dono troca papel, e nunca o próprio", async () => {
    como("gerente");
    expect((await alterarPapelMembro(FUNC, "gerente")).ok).toBe(false);
    como("patrao");
    expect((await alterarPapelMembro(FUNC, "gerente")).ok).toBe(true);
    expect(membro(FUNC)?.papel).toBe("gerente");
    expect((await alterarPapelMembro(DONO, "funcionario")).ok).toBe(false);
    expect((await alterarPapelMembro(DEFORA, "gerente")).ok).toBe(false);
  });
});
