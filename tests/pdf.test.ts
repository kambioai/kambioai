import { describe, expect, it } from "vitest";

import type { OSDocumento } from "@/lib/os/documento";
import { montarComprovante } from "@/lib/pdf/comprovante";
import { gerarPdfBuffer } from "@/lib/pdf/documento-orcamento";
import { textoPdf } from "@/lib/pdf/texto";

import { hoje, oficina, oficinaVazia, os, peca, servico } from "./apoio-pdf";

// Garante que o @react-pdf renderiza de verdade (pega regressão de fonte/estilo).
async function gerar(extra: Partial<OSDocumento>, recibo = false, of = oficina) {
  const buf = await gerarPdfBuffer(
    montarComprovante({ oficina: of, os: { ...os, ...extra }, recibo, hoje }),
    null,
  );
  const texto = buf.toString("latin1");
  expect(texto.slice(0, 4)).toBe("%PDF");
  return { paginas: (texto.match(/\/Type \/Page\b(?!s)/g) ?? []).length };
}

describe("gerarPdfBuffer", () => {
  it.each([
    ["orçamento", { status: "orcamento" as const }, false],
    ["OS mista", { status: "em_servico" as const }, false],
    ["OS só de peça", { itens: [peca] }, false],
    ["OS só de serviço", { itens: [servico] }, false],
    ["recibo", {}, true],
    ["recibo de balcão", { placa: null, cliente: null }, true],
  ])("%s cabe em uma página", async (_nome, extra, recibo) => {
    expect((await gerar(extra, recibo)).paginas).toBe(1);
  }, 20_000);

  it("oficina sem nada preenchido", async () => {
    expect((await gerar({ cliente: null }, false, oficinaVazia)).paginas).toBe(1);
  }, 20_000);

  it("relato e observações no limite, com muitas linhas, não travam o PDF", async () => {
    const texto = "Linha de texto\n".repeat(66);
    const tudo = { status: "pronto" as const, relato: texto, observacoes: texto };
    expect((await gerar(tudo)).paginas).toBeGreaterThan(1);
  }, 20_000);

  // Qualquer caractere fora da fonte derrubava o PDF inteiro, em qualquer campo.
  it("emoji, símbolo, outro alfabeto e quebra de linha não derrubam o PDF", async () => {
    const t = "ok 👍 ✔️ → ≥ 中 č\n\nfim\t“a” – … ½ º\u0301";
    const extra = {
      relato: t, observacoes: t, status: "pronto" as const, itens: [{ ...peca, descricao: t, codigo: t }],
      modelo: t, cliente: { nome: t, documento: null, telefone: null },
    };
    expect((await gerar(extra, false, { ...oficina, nome: t, garantiaTexto: t })).paginas).toBe(1);
  }, 20_000);

  it("40 itens quebram em páginas", async () => {
    const itens = Array.from({ length: 40 }, (_, i) => (i % 2 ? peca : servico));
    expect((await gerar({ itens })).paginas).toBeGreaterThan(1);
  }, 20_000);
});

describe("textoPdf", () => {
  it("troca ou tira só o que a fonte não desenha", () => {
    expect(textoPdf("Óleo 10W-40 ½ ação “ok” – R$ 5")).toBe("Óleo 10W-40 ½ ação “ok” – R$ 5");
    expect(textoPdf("frente → trás 👍 fim\r\nnovo č")).toBe("frente -> trás fim\nnovo c");
    expect(textoPdf("👍")).toBe("");
  });
});
