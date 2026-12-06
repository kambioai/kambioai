import { beforeEach, describe, expect, it, vi } from "vitest";

// PLAN-5 Fase 2 — prova que a urgência/TTL chegam ao web-push (avisos na hora)
// e que essas opções de transporte NÃO vazam no corpo que o service worker lê.

const sendNotification = vi.fn();
vi.mock("web-push", () => ({
  default: {
    setVapidDetails: vi.fn(),
    sendNotification: (...args: unknown[]) => sendNotification(...args),
  },
}));

process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = "pub";
process.env.VAPID_PRIVATE_KEY = "priv";

import { enviarPushEmpresa, type PushPayload } from "@/lib/push/servidor";

type Svc = Parameters<typeof enviarPushEmpresa>[0];

function fakeSvc(): Svc {
  const inscricoes = [
    { id: "1", endpoint: "https://push/x", chaves: { p256dh: "a", auth: "b" } },
  ];
  return {
    from: () => ({
      select: () => ({ eq: () => ({ data: inscricoes }) }),
      delete: () => ({ in: async () => ({}) }),
    }),
  } as unknown as Svc;
}

async function enviar(payload: PushPayload) {
  await enviarPushEmpresa(fakeSvc(), "emp", payload);
  const [, corpo, opcoes] = sendNotification.mock.calls[0] as [
    unknown,
    string,
    { urgency: string; TTL: number },
  ];
  return { conteudo: JSON.parse(corpo), opcoes };
}

describe("enviarPush — urgência e TTL", () => {
  beforeEach(() => sendNotification.mockClear());

  it("urgência alta + TTL são passadas ao web-push", async () => {
    const { opcoes } = await enviar({
      titulo: "Entrou dinheiro",
      corpo: "Corsa ABC1D23 — recebido R$ 350,00",
      urgencia: "high",
      ttl: 3600,
    });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(opcoes).toMatchObject({ urgency: "high", TTL: 3600 });
  });

  it("sem urgência explícita: normal + TTL padrão (1 dia)", async () => {
    const { opcoes } = await enviar({ titulo: "Lembrete", corpo: "Ligar" });
    expect(opcoes).toMatchObject({ urgency: "normal", TTL: 86_400 });
  });

  it("urgência/TTL não vazam no corpo que o service worker lê", async () => {
    const { conteudo } = await enviar({
      titulo: "OS atualizada",
      corpo: "Corsa ABC1D23 agora está Pronto",
      urgencia: "high",
      ttl: 3600,
    });
    expect(conteudo.titulo).toBe("OS atualizada");
    expect(conteudo.corpo).toBe("Corsa ABC1D23 agora está Pronto");
    expect(conteudo.urgencia).toBeUndefined();
    expect(conteudo.ttl).toBeUndefined();
  });
});
