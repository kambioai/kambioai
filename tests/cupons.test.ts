import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  montarParamsCupom,
  normalizarCodigo,
  promosUsadosNaSessao,
  rotuloDesconto,
} from "@/lib/stripe/cupons";
import { admin, temSupabase } from "./apoio-supabase";

// PLAN-6 Fase 7 — cupons de verdade no Stripe. Parte PURA (sempre roda) +
// integração do webhook que incrementa `usos` (precisa da migração 0034).

describe("cupons: helpers puros", () => {
  it("normaliza o código (maiúsculas, sem espaços)", () => {
    expect(normalizarCodigo(" fund ador ")).toBe("FUNDADOR");
  });

  it("tira acentos e caracteres que o Stripe não aceita no código", () => {
    // O Stripe só aceita A–Z e 0–9 no promotion code.
    expect(normalizarCodigo("DEGRAÇA")).toBe("DEGRACA");
    expect(normalizarCodigo("promoção 50!")).toBe("PROMOCAO50");
  });

  it("monta coupon de percentual com duração 'só o 1º mês'", () => {
    const p = montarParamsCupom({
      codigo: "fundador",
      descricao: "Piloto",
      tipo: "percentual",
      percentual: 50,
      duracao: "once",
    });
    expect(p.code).toBe("FUNDADOR");
    expect(p.coupon.percent_off).toBe(50);
    expect(p.coupon.duration).toBe("once");
    expect(p.coupon.amount_off).toBeUndefined();
    expect(p.coupon.duration_in_months).toBeUndefined();
    expect(p.expiresAt).toBeUndefined();
  });

  it("monta coupon de valor fixo (R$) repetindo por N meses", () => {
    const p = montarParamsCupom({
      codigo: "BLACK",
      descricao: "Promo",
      tipo: "valor",
      valorCentavos: 3000,
      duracao: "repeating",
      meses: 3,
    });
    expect(p.coupon.amount_off).toBe(3000);
    expect(p.coupon.currency).toBe("brl");
    expect(p.coupon.percent_off).toBeUndefined();
    expect(p.coupon.duration).toBe("repeating");
    expect(p.coupon.duration_in_months).toBe(3);
  });

  it("limite de usos vira max_redemptions (e sem limite fica indefinido)", () => {
    const comLimite = montarParamsCupom({
      codigo: "TESTAR",
      descricao: "30 oficinas",
      tipo: "percentual",
      percentual: 100,
      duracao: "once",
      maxUsos: 30,
    });
    expect(comLimite.maxRedemptions).toBe(30);

    const semLimite = montarParamsCupom({
      codigo: "ILIMITADO",
      descricao: "sem teto",
      tipo: "percentual",
      percentual: 10,
      duracao: "once",
    });
    expect(semLimite.maxRedemptions).toBeUndefined();

    expect(() =>
      montarParamsCupom({
        codigo: "ZERO",
        descricao: "x",
        tipo: "percentual",
        percentual: 10,
        duracao: "once",
        maxUsos: 0,
      }),
    ).toThrow();
  });

  it("validade vira expires_at (unix futuro)", () => {
    const p = montarParamsCupom({
      codigo: "X",
      descricao: "y",
      tipo: "percentual",
      percentual: 10,
      duracao: "once",
      validade: "2099-12-31",
    });
    expect(typeof p.expiresAt).toBe("number");
    expect(p.expiresAt!).toBeGreaterThan(Date.now() / 1000);
  });

  it("recusa percentual fora de 1..100 e valor <= 0", () => {
    expect(() =>
      montarParamsCupom({ codigo: "A", descricao: "b", tipo: "percentual", percentual: 0, duracao: "once" }),
    ).toThrow();
    expect(() =>
      montarParamsCupom({ codigo: "A", descricao: "b", tipo: "valor", valorCentavos: 0, duracao: "once" }),
    ).toThrow();
    expect(() =>
      montarParamsCupom({ codigo: "A", descricao: "b", tipo: "percentual", percentual: 10, duracao: "repeating", meses: 0 }),
    ).toThrow();
  });

  it("rotula o desconto para a tela", () => {
    // Intl usa espaço não-separável entre "R$" e o número → normaliza os espaços.
    const n = (s: string) => s.replace(/\s/g, " ");
    expect(n(rotuloDesconto({ percentual: 50, duracao: "once" }))).toBe("50% no 1º mês");
    expect(n(rotuloDesconto({ valorCentavos: 3000, duracao: "repeating", meses: 3 }))).toBe(
      "R$ 30,00 por 3 meses",
    );
    expect(n(rotuloDesconto({ percentual: 100, duracao: "forever" }))).toBe("100% pra sempre");
  });

  it("extrai os promotion codes usados numa sessão", () => {
    const ids = promosUsadosNaSessao({
      discounts: [
        { coupon: null, promotion_code: "promo_abc" },
        { coupon: "co_x", promotion_code: null },
        { coupon: null, promotion_code: { id: "promo_def" } },
      ],
    } as unknown as Parameters<typeof promosUsadosNaSessao>[0]);
    expect(ids).toEqual(["promo_abc", "promo_def"]);
  });
});

const WEBHOOK_SECRET = "whsec_teste_kambio_cupom";
const d = temSupabase ? describe : describe.skip;

d("cupom: webhook incrementa `usos` (integração)", () => {
  const cuponsIds: string[] = [];
  let stripe: Stripe;
  const promoId = `promo_teste_${Date.now()}`;

  beforeAll(() => {
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy_para_teste";
    process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  });

  afterAll(async () => {
    const a = admin();
    for (const id of cuponsIds) await a.from("cupons").delete().eq("id", id);
  });

  async function enviar(evento: object) {
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const payload = JSON.stringify(evento);
    const sig = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: WEBHOOK_SECRET,
    });
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": sig },
      body: payload,
    });
    return POST(req);
  }

  it("checkout.session.completed com cupom soma 1 em `usos`", async () => {
    const a = admin();
    const { data: cupom } = await a
      .from("cupons")
      .insert({
        codigo: `TESTE${Date.now()}`,
        descricao: "cupom de teste",
        percentual: 50,
        duracao: "once",
        stripe_promo_id: promoId,
      })
      .select("id, usos")
      .single();
    if (!cupom) throw new Error("não criei o cupom de teste");
    cuponsIds.push(cupom.id);
    expect(cupom.usos).toBe(0);

    // Sessão SEM subscription (não chama a API do Stripe) mas COM desconto.
    const resp = await enviar({
      id: "evt_cupom",
      object: "event",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_teste",
          object: "checkout.session",
          metadata: {},
          discounts: [{ coupon: null, promotion_code: promoId }],
        },
      },
    });
    expect(resp.status).toBe(200);

    const { data: dep } = await a
      .from("cupons")
      .select("usos")
      .eq("id", cupom.id)
      .single();
    expect(dep?.usos).toBe(1);
  });
});
