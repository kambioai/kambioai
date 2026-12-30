import { describe, expect, it } from "vitest";

import { processar, type Contexto, type IntentOS } from "@/server/voz-core";

// PLAN-4 Fase 3 — compra sob demanda: o custo pago na peça (what a pessoa pagou
// na autopeças) entra pelo `custo_avulso`/campo de custo e o servidor calcula a
// margem. O funcionário informa o custo mas NÃO vê custo/lucro no cartão.

const PASTILHA = "11111111-1111-1111-1111-111111111111";

function ctx(papel: "patrao" | "funcionario"): Contexto {
  return {
    papel,
    empresaId: "e",
    userId: "u",
    catalogo: [
      { id: PASTILHA, nome: "Pastilha", tipo: "produto", custo: 8000, preco: 15000 },
    ],
    itensContexto: [],
    veiculos: [],
    taxas: [],
    skuAtivo: false,
    variantesPorItem: {},
  };
}

function intent(itens: IntentOS["itens"]): IntentOS {
  return {
    placa: "ABC1D23",
    modelo: null,
    marca: null,
    ano: null,
    km: null,
    clienteNome: null,
    itens,
    forma: "pix",
    parcelas: 1,
    totalFaladoReais: null,
    status: "entregue",
    transcricao: "",
  };
}

describe("compra sob demanda: custo pago na peça", () => {
  it("patrão: custo informado sobrepõe o do catálogo e a margem fecha", () => {
    const { resolvidos, cartao } = processar(
      ctx("patrao"),
      intent([
        {
          itemId: PASTILHA,
          descricao: "",
          quantidade: 1,
          custoAvulsoReais: 100, // paguei R$100 na peça (catálogo era 80)
          precoAvulsoReais: null,
          varianteId: null,
          tipo: null,
        },
      ]),
    );
    expect(resolvidos[0]?.custoCentavos).toBe(10000);
    expect(cartao.totalCentavos).toBe(15000); // preço do catálogo
    expect(cartao.custoTotalCentavos).toBe(10000);
    expect(cartao.lucroCentavos).toBe(5000); // 150 − 100
  });

  it("patrão: peça avulsa (fora do catálogo) com preço + custo falados", () => {
    const { resolvidos, cartao } = processar(
      ctx("patrao"),
      intent([
        {
          itemId: null,
          descricao: "Bieleta",
          quantidade: 1,
          custoAvulsoReais: 80,
          precoAvulsoReais: 150,
          varianteId: null,
          tipo: null,
        },
      ]),
    );
    expect(resolvidos[0]?.precoCentavos).toBe(15000);
    expect(resolvidos[0]?.custoCentavos).toBe(8000);
    expect(cartao.lucroCentavos).toBe(7000);
  });

  it("funcionário: informa o custo (grava), mas o cartão não mostra custo/lucro", () => {
    const { resolvidos, cartao } = processar(
      ctx("funcionario"),
      intent([
        {
          itemId: PASTILHA,
          descricao: "",
          quantidade: 1,
          custoAvulsoReais: 100,
          precoAvulsoReais: null,
          varianteId: null,
          tipo: null,
        },
      ]),
    );
    // Grava o custo que o funcionário informou (vai pro banco)...
    expect(resolvidos[0]?.custoCentavos).toBe(10000);
    // ...mas o cartão dele não revela custo nem lucro.
    expect(cartao.mostrarDinheiro).toBe(false);
    expect(cartao.custoTotalCentavos).toBe(0);
    expect(cartao.lucroCentavos).toBe(0);
    expect(cartao.totalCentavos).toBe(15000); // só o preço de venda
  });

  it("funcionário: preço falado de peça avulsa é ignorado (só o custo conta)", () => {
    const { resolvidos } = processar(
      ctx("funcionario"),
      intent([
        {
          itemId: null,
          descricao: "Bieleta",
          quantidade: 1,
          custoAvulsoReais: 80,
          precoAvulsoReais: 150, // ignorado para o funcionário (§5 invariante 5)
          varianteId: null,
          tipo: null,
        },
      ]),
    );
    expect(resolvidos[0]?.precoCentavos).toBe(0);
    expect(resolvidos[0]?.custoCentavos).toBe(8000);
  });
});
