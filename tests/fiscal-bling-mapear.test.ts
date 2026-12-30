import { describe, expect, it } from "vitest";

import {
  centavosParaReais,
  dataHoraOperacaoBling,
  dataOperacaoBling,
  mapearNfceBling,
  mapearNfeBling,
  soDigitos,
  tipoPessoaPorDoc,
  tiposPagamentoBling,
} from "@/lib/fiscal/bling/mapear";
import type { PayloadFiscal } from "@/lib/fiscal/payload";

// PLAN-10 Fase 3 — mapeia o pacote (só venda) → corpo da NF-e da Bling.
// Garante: dinheiro em reais, só produto na NF-e de peça, pessoa F/J pelo
// documento e NADA de custo/taxa/lucro no corpo.

function pacote(over: Partial<PayloadFiscal> = {}): PayloadFiscal {
  return {
    versao: "1.0",
    emitente: {
      nome: "Oficina Teste",
      cnpj: "12345678000190",
      inscricaoEstadual: null,
      inscricaoMunicipal: null,
      regimeTributario: null,
      endereco: null,
    },
    referencia: {
      osId: "os-1",
      placa: "ABC1D23",
      veiculo: "VW Gol · 2015",
      dataIso: "2026-12-22T12:00:00.000Z",
    },
    destinatario: { nome: "João", telefone: null, documento: "123.456.789-00" },
    pagamento: { forma: "pix", parcelas: null },
    itens: [
      {
        descricao: "Pastilha de freio",
        tipo: "produto",
        quantidade: 2,
        valorUnitarioCentavos: 8000,
        valorTotalCentavos: 16000,
        codigo: "PF-123",
      },
      {
        descricao: "Mão de obra",
        tipo: "servico",
        quantidade: 1,
        valorUnitarioCentavos: 5000,
        valorTotalCentavos: 5000,
        codigo: null,
      },
    ],
    totais: {
      produtosCentavos: 16000,
      servicosCentavos: 5000,
      totalCentavos: 21000,
    },
    ...over,
  };
}

describe("helpers puros do mapeador Bling", () => {
  it("soDigitos tira tudo que não é número", () => {
    expect(soDigitos("123.456.789-00")).toBe("12345678900");
    expect(soDigitos("  ")).toBeNull();
    expect(soDigitos(null)).toBeNull();
  });

  it("tipoPessoa: CPF → F, CNPJ → J, resto → null", () => {
    expect(tipoPessoaPorDoc("123.456.789-00")).toBe("F"); // 11 dígitos
    expect(tipoPessoaPorDoc("12.345.678/0001-90")).toBe("J"); // 14 dígitos
    expect(tipoPessoaPorDoc("123")).toBeNull();
    expect(tipoPessoaPorDoc(null)).toBeNull();
  });

  it("centavos → reais", () => {
    expect(centavosParaReais(8000)).toBe(80);
    expect(centavosParaReais(12345)).toBe(123.45);
    expect(centavosParaReais(100)).toBe(1);
  });

  it("dataOperacao: ISO → YYYY-MM-DD no fuso de São Paulo", () => {
    expect(dataOperacaoBling("2026-12-22T12:00:00.000Z")).toBe("2026-12-22");
    // 02:00 UTC ainda é 23:00 do dia anterior em São Paulo (UTC-3)
    expect(dataOperacaoBling("2026-12-22T02:00:00.000Z")).toBe("2026-12-21");
    // data inválida não quebra (cai pra hoje, no formato certo)
    expect(dataOperacaoBling("xxx")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("mapearNfeBling", () => {
  it("só PRODUTO entra na NF-e de peça (serviço fica de fora)", () => {
    const nfe = mapearNfeBling(pacote());
    expect(nfe.itens).toHaveLength(1);
    expect(nfe.itens[0]).toMatchObject({
      codigo: "PF-123",
      descricao: "Pastilha de freio",
      quantidade: 2,
      valor: 80, // 8000 centavos → R$ 80 (unitário, em reais)
    });
    expect(nfe.tipo).toBe(1);
  });

  it("contato: nome, documento só-dígitos e pessoa física", () => {
    const nfe = mapearNfeBling(pacote());
    expect(nfe.contato).toEqual({
      nome: "João",
      tipoPessoa: "F",
      numeroDocumento: "12345678900",
    });
  });

  it("sem destinatário → consumidor não identificado", () => {
    const nfe = mapearNfeBling(pacote({ destinatario: null }));
    expect(nfe.contato.nome).toBe("Consumidor não identificado");
    expect(nfe.contato.tipoPessoa).toBeNull();
    expect(nfe.contato.numeroDocumento).toBeNull();
  });

  it("NUNCA vaza custo/taxa/lucro no corpo", () => {
    const json = JSON.stringify(mapearNfeBling(pacote())).toLowerCase();
    expect(json).not.toContain("custo");
    expect(json).not.toContain("lucro");
    expect(json).not.toContain("taxa");
  });
});

describe("mapearNfceBling (NFC-e, modelo 65 — nota de balcão)", () => {
  it("só PRODUTO entra (serviço fica de fora), em reais", () => {
    const nfce = mapearNfceBling(pacote());
    expect(nfce.itens).toHaveLength(1);
    expect(nfce.itens[0]).toMatchObject({
      codigo: "PF-123",
      descricao: "Pastilha de freio",
      quantidade: 2,
      valor: 80,
    });
    expect(nfce.tipo).toBe(1);
  });

  it("com CPF → manda destinatário (CPF na nota), só dígitos e pessoa física", () => {
    const nfce = mapearNfceBling(pacote());
    expect(nfce.contato).toEqual({
      nome: "João",
      tipoPessoa: "F",
      numeroDocumento: "12345678900",
      contribuinte: 9,
    });
  });

  it("sem documento → NÃO manda destinatário (consumidor não identificado)", () => {
    const nfce = mapearNfceBling(pacote({ destinatario: null }));
    expect(nfce.contato).toBeUndefined();
  });

  it("com nome mas SEM CPF → ainda omite destinatário (nome sem CPF não identifica)", () => {
    const nfce = mapearNfceBling(
      pacote({
        destinatario: { nome: "Maria", telefone: null, documento: null },
      }),
    );
    expect(nfce.contato).toBeUndefined();
  });

  it("NUNCA vaza custo/taxa/lucro no corpo", () => {
    const json = JSON.stringify(mapearNfceBling(pacote())).toLowerCase();
    expect(json).not.toContain("custo");
    expect(json).not.toContain("lucro");
    expect(json).not.toContain("taxa");
  });

  it("manda unidade, tipo e data com hora de São Paulo", () => {
    const nfce = mapearNfceBling(pacote());
    expect(nfce.itens[0]).toMatchObject({ unidade: "UN", tipo: "P" });
    expect(nfce.dataOperacao).toBe("2026-12-22 09:00:00");
    expect(dataHoraOperacaoBling("2026-12-22T02:00:00.000Z")).toBe(
      "2026-12-21 23:00:00",
    );
  });

  it("pagamento soma só as PEÇAS (a mão de obra não está nesta nota)", () => {
    expect(mapearNfceBling(pacote()).parcelas).toEqual([
      { data: "2026-12-22", valor: 160 },
    ]);
    expect(mapearNfceBling(pacote(), 77).parcelas[0]?.formaPagamento).toEqual({
      id: 77,
    });
  });

  it("forma de pagamento da OS → códigos da Bling", () => {
    expect(tiposPagamentoBling("pix")).toEqual([17, 20]);
    expect(tiposPagamentoBling("credito")).toEqual([3]);
    expect(tiposPagamentoBling("indefinido")).toEqual([]);
  });
});
