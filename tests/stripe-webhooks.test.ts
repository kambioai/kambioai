import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  avisoCobranca,
  nivelAcesso,
} from "@/lib/stripe/acesso";
import { admin, temSupabase } from "./apoio-supabase";

// Teste mínimo exigido (CLAUDE.md §13): webhooks do Stripe. Duas partes:
// 1) régua de cobrança como função pura (sempre roda);
// 2) a rota de webhook: verifica a assinatura e muda o status da empresa.

const WEBHOOK_SECRET = "whsec_teste_kambio_123";

function diasAtras(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function horasAtras(n: number): string {
  return new Date(Date.now() - n * 3_600_000).toISOString();
}

describe("régua de cobrança (função pura)", () => {
  it("ativa e pendente têm acesso completo", () => {
    expect(nivelAcesso("ativa", null)).toBe("completo");
    expect(nivelAcesso("pendente", null)).toBe("completo");
  });

  it("cortesia (isento) tem acesso completo mesmo bloqueada/inadimplente", () => {
    // 4º arg = isento: a régua nunca toca uma empresa de cortesia (PLAN-7 F3).
    expect(nivelAcesso("bloqueada", null, new Date(), true)).toBe("completo");
    expect(nivelAcesso("cancelada", null, new Date(), true)).toBe("completo");
    expect(nivelAcesso("inadimplente", diasAtras(30), new Date(), true)).toBe(
      "completo",
    );
    expect(avisoCobranca("inadimplente", diasAtras(30), new Date(), true)).toBeNull();
  });

  it("inadimplente: completo nas primeiras 24h, bloqueado depois (PLAN-7 F4)", () => {
    expect(nivelAcesso("inadimplente", horasAtras(1))).toBe("completo");
    expect(nivelAcesso("inadimplente", horasAtras(23))).toBe("completo");
    expect(nivelAcesso("inadimplente", horasAtras(24))).toBe("bloqueado");
    expect(nivelAcesso("inadimplente", diasAtras(2))).toBe("bloqueado");
  });

  it("bloqueada e cancelada são sempre bloqueio", () => {
    expect(nivelAcesso("bloqueada", null)).toBe("bloqueado");
    expect(nivelAcesso("cancelada", null)).toBe("bloqueado");
  });

  it("dá aviso quando inadimplente e nenhum quando em dia", () => {
    expect(avisoCobranca("ativa", null)).toBeNull();
    expect(avisoCobranca("inadimplente", diasAtras(1))).toBeTruthy();
  });
});

const d = temSupabase ? describe : describe.skip;

d("webhook do Stripe (assinatura + status)", () => {
  const empresas: string[] = [];
  let customerId = "";
  let stripe: Stripe;

  beforeAll(() => {
    // Chaves de teste: o constructEvent é só HMAC local, não chama a API.
    process.env.STRIPE_SECRET_KEY = "sk_test_dummy_para_teste";
    process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    customerId = `cus_teste_${Date.now()}`;
  });

  afterAll(async () => {
    const a = admin();
    for (const id of empresas) await a.from("empresas").delete().eq("id", id);
  });

  async function enviar(evento: object, assinaturaValida = true) {
    const { POST } = await import("@/app/api/stripe/webhook/route");
    const payload = JSON.stringify(evento);
    const sig = assinaturaValida
      ? stripe.webhooks.generateTestHeaderString({
          payload,
          secret: WEBHOOK_SECRET,
        })
      : "assinatura_invalida";
    const req = new Request("http://localhost/api/stripe/webhook", {
      method: "POST",
      headers: { "stripe-signature": sig },
      body: payload,
    });
    return POST(req);
  }

  it("falha de pagamento marca inadimplente; pagamento volta a ativar", async () => {
    const a = admin();
    const { data: emp } = await a
      .from("empresas")
      .insert({
        nome: "Oficina Stripe",
        segmento: "oficina_moto",
        status_assinatura: "ativa",
        stripe_customer_id: customerId,
      })
      .select("id")
      .single();
    if (!emp) throw new Error("não criei a empresa de teste");
    empresas.push(emp.id);

    // Assinatura inválida: não muda nada e responde 400.
    const ruim = await enviar(
      {
        id: "evt_ruim",
        object: "event",
        type: "invoice.payment_failed",
        data: { object: { id: "in_x", object: "invoice", customer: customerId, metadata: {} } },
      },
      false,
    );
    expect(ruim.status).toBe(400);

    // payment_failed válido → inadimplente.
    const falhou = await enviar({
      id: "evt_falha",
      object: "event",
      type: "invoice.payment_failed",
      data: { object: { id: "in_1", object: "invoice", customer: customerId, metadata: {} } },
    });
    expect(falhou.status).toBe(200);
    const { data: dep1 } = await a
      .from("empresas")
      .select("status_assinatura, inadimplente_desde")
      .eq("id", emp.id)
      .single();
    expect(dep1?.status_assinatura).toBe("inadimplente");
    expect(dep1?.inadimplente_desde).toBeTruthy();

    // invoice.paid → ativa de novo, zera a inadimplência.
    const pagou = await enviar({
      id: "evt_pago",
      object: "event",
      type: "invoice.paid",
      data: { object: { id: "in_2", object: "invoice", customer: customerId, metadata: {} } },
    });
    expect(pagou.status).toBe(200);
    const { data: dep2 } = await a
      .from("empresas")
      .select("status_assinatura, inadimplente_desde")
      .eq("id", emp.id)
      .single();
    expect(dep2?.status_assinatura).toBe("ativa");
    expect(dep2?.inadimplente_desde).toBeNull();
  });

  it("cancelamento agendado (cancel_at_period_end) corta o acesso na hora", async () => {
    const a = admin();
    const cid = `cus_cape_${Date.now()}`;
    const { data: emp } = await a
      .from("empresas")
      .insert({
        nome: "Oficina Cancelar",
        segmento: "oficina_moto",
        status_assinatura: "ativa",
        stripe_customer_id: cid,
      })
      .select("id")
      .single();
    if (!emp) throw new Error("não criei a empresa de teste");
    empresas.push(emp.id);

    // status segue `active`, mas agendado pra cancelar → política do dono: corta já.
    const r = await enviar({
      id: "evt_cape",
      object: "event",
      type: "customer.subscription.updated",
      data: {
        object: {
          id: "sub_cape",
          object: "subscription",
          status: "active",
          cancel_at_period_end: true,
          customer: cid,
          items: { data: [] },
          metadata: {},
        },
      },
    });
    expect(r.status).toBe(200);
    const { data: dep } = await a
      .from("empresas")
      .select("status_assinatura, cancelada_em")
      .eq("id", emp.id)
      .single();
    expect(dep?.status_assinatura).toBe("cancelada");
    expect(dep?.cancelada_em).toBeTruthy();
  });

  it("reembolso total corta o acesso; parcial não mexe", async () => {
    const a = admin();
    const cid = `cus_ref_${Date.now()}`;
    // Sem stripe_subscription_id: o handler não chama a API do Stripe.
    const { data: emp } = await a
      .from("empresas")
      .insert({
        nome: "Oficina Reembolso",
        segmento: "oficina_moto",
        status_assinatura: "ativa",
        stripe_customer_id: cid,
      })
      .select("id")
      .single();
    if (!emp) throw new Error("não criei a empresa de teste");
    empresas.push(emp.id);

    // Reembolso PARCIAL: nada muda.
    const parcial = await enviar({
      id: "evt_ref_parcial",
      object: "event",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_1",
          object: "charge",
          customer: cid,
          amount: 1000,
          amount_refunded: 400,
          refunded: false,
          metadata: {},
        },
      },
    });
    expect(parcial.status).toBe(200);
    const { data: dep0 } = await a
      .from("empresas")
      .select("status_assinatura")
      .eq("id", emp.id)
      .single();
    expect(dep0?.status_assinatura).toBe("ativa");

    // Reembolso TOTAL: cancela.
    const total = await enviar({
      id: "evt_ref_total",
      object: "event",
      type: "charge.refunded",
      data: {
        object: {
          id: "ch_2",
          object: "charge",
          customer: cid,
          amount: 1000,
          amount_refunded: 1000,
          refunded: true,
          metadata: {},
        },
      },
    });
    expect(total.status).toBe(200);
    const { data: dep1 } = await a
      .from("empresas")
      .select("status_assinatura, cancelada_em")
      .eq("id", emp.id)
      .single();
    expect(dep1?.status_assinatura).toBe("cancelada");
    expect(dep1?.cancelada_em).toBeTruthy();
  });
});
