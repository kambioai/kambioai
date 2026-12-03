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
    ehOrcamento: false,
    itens: [
      { descricao: "Pastilha", quantidade: 1, precoCentavos: 15000, tipo: "produto" },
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
});
