import { describe, expect, it } from "vitest";

import { montarComprovante } from "@/lib/pdf/comprovante";

// PDF do orçamento/OS (PLAN-3 Fase 7): SÓ valores de venda. O helper nem recebe
// custo/taxa — estes testes garantem que nada disso vaza pro comprovante.
describe("montarComprovante", () => {
  const dados = montarComprovante({
    oficina: "Oficina Teste",
    placa: "ABC1D23",
    marca: "Honda",
    modelo: "CG 160",
    ano: 2015,
    km: 45000,
    cliente: "João",
    pagamento: "Pix",
    ehOrcamento: false,
    itens: [
      { descricao: "Pastilha", quantidade: 2, precoCentavos: 15000, tipo: "produto" },
      { descricao: "Alinhamento", quantidade: 1, precoCentavos: 7000, tipo: "servico" },
    ],
    totalCentavos: 37000,
    dataRotulo: "03/12/2026",
  });

  it("separa produtos e mão de obra (preço de venda × quantidade)", () => {
    expect(dados.produtosCentavos).toBe(30000);
    expect(dados.maoDeObraCentavos).toBe(7000);
    expect(dados.totalCentavos).toBe(37000);
    expect(dados.itens[0]?.totalCentavos).toBe(30000);
  });

  it("monta a linha do veículo (marca modelo · ano · km)", () => {
    expect(dados.veiculo).toBe("Honda CG 160 · 2015 · 45.000 km");
  });

  it("NUNCA inclui custo, taxa ou lucro", () => {
    const json = JSON.stringify(dados).toLowerCase();
    expect(json).not.toContain("custo");
    expect(json).not.toContain("taxa");
    expect(json).not.toContain("lucro");
  });

  it("orçamento sem veículo/cliente também monta", () => {
    const orc = montarComprovante({
      oficina: "X",
      placa: null,
      marca: null,
      modelo: null,
      ano: null,
      km: null,
      cliente: null,
      pagamento: "Orçamento",
      ehOrcamento: true,
      itens: [{ descricao: "Revisão", quantidade: 1, precoCentavos: 20000, tipo: "servico" }],
      totalCentavos: 20000,
      dataRotulo: "03/12/2026",
    });
    expect(orc.veiculo).toBe("");
    expect(orc.produtosCentavos).toBe(0);
    expect(orc.maoDeObraCentavos).toBe(20000);
    expect(orc.ehOrcamento).toBe(true);
  });
});
