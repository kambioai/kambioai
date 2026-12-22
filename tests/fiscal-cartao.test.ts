import { describe, expect, it } from "vitest";

import {
  estadoCartaoFiscal,
  type EventoFiscalResumo,
} from "@/lib/fiscal/cartao";

// PLAN-9 Fase 6 — o cartão de nota fiscal na OS decide a aparência pelo último
// evento. A lógica é pura; aqui travamos o mapeamento (o componente só renderiza).

function ev(p: Partial<EventoFiscalResumo>): EventoFiscalResumo {
  return {
    status: "enviado",
    tipo: "emissao",
    numero: null,
    serie: null,
    chaveAcesso: null,
    linkPdf: null,
    linkXml: null,
    mensagem: null,
    ...p,
  };
}

describe("estadoCartaoFiscal", () => {
  it("sem evento → não enviada", () => {
    expect(estadoCartaoFiscal(null, false)).toBe("nao_enviada");
  });

  it("emissão: mapeia cada status", () => {
    expect(estadoCartaoFiscal(ev({ status: "confirmado" }), false)).toBe(
      "emitida",
    );
    expect(estadoCartaoFiscal(ev({ status: "enviado" }), false)).toBe("enviado");
    expect(estadoCartaoFiscal(ev({ status: "pendente" }), false)).toBe(
      "pendente",
    );
    expect(estadoCartaoFiscal(ev({ status: "erro" }), false)).toBe("erro");
    expect(estadoCartaoFiscal(ev({ status: "cancelado" }), false)).toBe(
      "cancelada",
    );
  });

  it("cancelamento enviado/confirmado → cancelada; pendente → não enviada", () => {
    expect(
      estadoCartaoFiscal(ev({ tipo: "cancelamento", status: "confirmado" }), false),
    ).toBe("cancelada");
    expect(
      estadoCartaoFiscal(ev({ tipo: "cancelamento", status: "enviado" }), false),
    ).toBe("cancelada");
    expect(
      estadoCartaoFiscal(ev({ tipo: "cancelamento", status: "pendente" }), false),
    ).toBe("nao_enviada");
  });

  it("feedback otimista: enviadoAgora mostra 'enviado' na hora", () => {
    expect(estadoCartaoFiscal(null, true)).toBe("enviado");
    expect(estadoCartaoFiscal(ev({ status: "pendente" }), true)).toBe("enviado");
  });

  it("enviadoAgora NÃO sobrepõe uma nota já emitida", () => {
    expect(estadoCartaoFiscal(ev({ status: "confirmado" }), true)).toBe(
      "emitida",
    );
  });
});
