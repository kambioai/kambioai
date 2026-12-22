import { describe, expect, it } from "vitest";

import {
  FORMATO_FISCAL_VERSAO,
  montarPayloadFiscal,
  type EmitenteFiscal,
} from "@/lib/fiscal/payload";

// PLAN-9 Fase 2 — o pacote fiscal é PURO e carrega SÓ valores de venda.
// A regra que não pode cair: custo/taxa/lucro NUNCA aparecem no pacote.

const emitente: EmitenteFiscal = {
  nome: "Oficina Teste",
  cnpj: "12345678000190",
  inscricaoEstadual: "ISENTO",
  inscricaoMunicipal: null,
  regimeTributario: "simples",
  endereco: {
    cep: "15000000",
    logradouro: "Rua A",
    numero: "100",
    bairro: "Centro",
    municipio: "São José do Rio Preto",
    uf: "SP",
  },
};

function montarExemplo() {
  return montarPayloadFiscal({
    emitente,
    os: {
      id: "os-123",
      placa: "ABC1D23",
      marca: "Honda",
      modelo: "CG 160",
      ano: 2015,
      km: 45000,
      dataIso: "2026-12-19T12:00:00.000Z",
    },
    cliente: { nome: "João", telefone: "17999990000", documento: null },
    pagamento: { forma: "credito", parcelas: 2 },
    itens: [
      {
        descricao: "Pastilha de freio",
        tipo: "produto",
        quantidade: 2,
        precoUnitarioCentavos: 9000,
        codigo: "BOS-123",
      },
      {
        descricao: "Alinhamento",
        tipo: "servico",
        quantidade: 1,
        precoUnitarioCentavos: 7000,
      },
    ],
  });
}

describe("montarPayloadFiscal", () => {
  it("calcula total do item (unitário × quantidade) e os subtotais por tipo", () => {
    const p = montarExemplo();
    expect(p.itens[0]?.valorTotalCentavos).toBe(18000); // 9000 × 2
    expect(p.itens[1]?.valorTotalCentavos).toBe(7000);
    expect(p.totais.produtosCentavos).toBe(18000);
    expect(p.totais.servicosCentavos).toBe(7000);
    expect(p.totais.totalCentavos).toBe(25000);
  });

  it("separa produto e serviço (NF-e/NFC-e vs NFS-e lá fora)", () => {
    const p = montarExemplo();
    expect(p.itens.filter((i) => i.tipo === "produto")).toHaveLength(1);
    expect(p.itens.filter((i) => i.tipo === "servico")).toHaveLength(1);
  });

  it("monta a referência da OS (placa, veículo descrito, data) e versão do formato", () => {
    const p = montarExemplo();
    expect(p.versao).toBe(FORMATO_FISCAL_VERSAO);
    expect(p.referencia.osId).toBe("os-123");
    expect(p.referencia.placa).toBe("ABC1D23");
    expect(p.referencia.veiculo).toBe("Honda CG 160 · 2015 · 45.000 km");
    expect(p.referencia.dataIso).toBe("2026-12-19T12:00:00.000Z");
  });

  it("preserva o código da peça e deixa null quando não há", () => {
    const p = montarExemplo();
    expect(p.itens[0]?.codigo).toBe("BOS-123");
    expect(p.itens[1]?.codigo).toBeNull();
  });

  it("NUNCA inclui custo, taxa ou lucro no pacote (serializado)", () => {
    const p = montarExemplo();
    const json = JSON.stringify(p).toLowerCase();
    expect(json).not.toContain("custo");
    expect(json).not.toContain("taxa");
    expect(json).not.toContain("lucro");
    expect(json).not.toContain("margem");
  });

  it("OS sem itens → totais zerados", () => {
    const p = montarPayloadFiscal({
      emitente,
      os: {
        id: "os-vazia",
        placa: null,
        marca: null,
        modelo: null,
        ano: null,
        km: null,
        dataIso: "2026-12-19T12:00:00.000Z",
      },
      cliente: null,
      pagamento: { forma: "dinheiro", parcelas: null },
      itens: [],
    });
    expect(p.itens).toHaveLength(0);
    expect(p.totais.totalCentavos).toBe(0);
    expect(p.referencia.veiculo).toBe("");
    expect(p.destinatario).toBeNull();
  });
});
