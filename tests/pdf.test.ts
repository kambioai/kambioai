import { describe, expect, it } from "vitest";

import { montarComprovante } from "@/lib/pdf/comprovante";
import { gerarPdfBuffer } from "@/lib/pdf/documento-orcamento";

// Garante que o @react-pdf renderiza o comprovante de verdade (pega regressão de
// fonte/estilo). Em produção o bundling do Next quebrava por fonte → por isso o
// `serverExternalPackages` no next.config.
describe("gerarPdfBuffer", () => {
  const dados = montarComprovante({
    oficina: "Oficina Teste",
    placa: "ABC1D23",
    marca: "Honda",
    modelo: "CG 160",
    ano: 2015,
    km: 45000,
    cliente: "João",
    pagamento: "Pix",
    tipo: "os",
    itens: [
      {
        descricao: "Pastilha",
        quantidade: 1,
        precoCentavos: 15000,
        tipo: "produto",
        codigo: "ONX-2012",
      },
      { descricao: "Alinhamento", quantidade: 1, precoCentavos: 7000, tipo: "servico" },
    ],
    totalCentavos: 22000,
    dataRotulo: "03/12/2026",
  });

  it("gera um PDF válido (%PDF) sem logo", async () => {
    const buf = await gerarPdfBuffer(dados, null);
    expect(buf.length).toBeGreaterThan(500);
    expect(buf.subarray(0, 4).toString("latin1")).toBe("%PDF");
  }, 20_000);

  it("gera o RECIBO DE ENTREGA (%PDF)", async () => {
    const recibo = montarComprovante({
      oficina: "Oficina Teste",
      placa: "ABC1D23",
      marca: "Chevrolet",
      modelo: "Onix",
      ano: 2012,
      km: null,
      cliente: null,
      pagamento: "Pix",
      tipo: "recibo",
      itens: [
        { descricao: "Pastilha", quantidade: 1, precoCentavos: 15000, tipo: "produto", codigo: "ONX-2012" },
      ],
      totalCentavos: 15000,
      dataRotulo: "04/12/2026",
    });
    const buf = await gerarPdfBuffer(recibo, null);
    expect(buf.subarray(0, 4).toString("latin1")).toBe("%PDF");
  }, 20_000);
});
