import { describe, expect, it } from "vitest";

import {
  processar,
  type Contexto,
  type IntentOS,
  type VarianteCtx,
} from "@/server/voz-core";

// PLAN-4 Fase 2 — a IA NUNCA vê SKU; o servidor resolve a variante pelo veículo.
// Estes testes travam a resolução (1 match / ambíguo / sem match / escolha /
// SKU desligado / funcionário sem custo). `processar` é função pura.

const ID_PASTILHA = "11111111-1111-1111-1111-111111111111";

function variante(p: Partial<VarianteCtx> & { id: string }): VarianteCtx {
  return {
    id: p.id,
    itemId: ID_PASTILHA,
    marca: p.marca ?? "Chevrolet",
    modelo: p.modelo ?? "Onix",
    anoDe: p.anoDe ?? null,
    anoAte: p.anoAte ?? null,
    motorVersao: p.motorVersao ?? null,
    codigo: p.codigo ?? null,
    custo: p.custo ?? 0,
    preco: p.preco ?? 0,
  };
}

function ctx(opts: {
  papel?: "patrao" | "funcionario";
  skuAtivo?: boolean;
  variantes?: VarianteCtx[];
}): Contexto {
  return {
    papel: opts.papel ?? "patrao",
    empresaId: "empresa-teste",
    userId: "user-teste",
    catalogo: [
      {
        id: ID_PASTILHA,
        nome: "Pastilha de freio",
        tipo: "produto",
        custo: 8000, // R$ 80 (preço/custo genéricos do item)
        preco: 15000, // R$ 150
      },
    ],
    itensContexto: [],
    veiculos: [],
    taxas: [],
    skuAtivo: opts.skuAtivo ?? false,
    variantesPorItem: opts.variantes ? { [ID_PASTILHA]: opts.variantes } : {},
  };
}

function intent(opts: {
  marca?: string | null;
  modelo?: string | null;
  ano?: number | null;
  varianteId?: string | null;
}): IntentOS {
  return {
    placa: "ABC1D23",
    modelo: opts.modelo ?? "Onix",
    marca: opts.marca ?? "Chevrolet",
    ano: opts.ano ?? 2012,
    km: null,
    clienteNome: null,
    itens: [
      {
        itemId: ID_PASTILHA,
        descricao: "",
        quantidade: 1,
        custoAvulsoReais: null,
        precoAvulsoReais: null,
        varianteId: opts.varianteId ?? null,
        tipo: null,
      },
    ],
    forma: "pix",
    parcelas: 1,
    totalFaladoReais: null,
    status: "entregue",
    transcricao: "",
  };
}

const V2012 = variante({
  id: "aaaaaaaa-0000-0000-0000-000000000001",
  anoDe: 2012,
  anoAte: 2012,
  codigo: "ONX12",
  custo: 9000,
  preco: 16000,
});
const V2013 = variante({
  id: "aaaaaaaa-0000-0000-0000-000000000002",
  anoDe: 2013,
  anoAte: 2013,
  codigo: "ONX13",
  custo: 9500,
  preco: 17000,
});
const V10 = variante({
  id: "bbbbbbbb-0000-0000-0000-000000000001",
  anoDe: 2012,
  anoAte: 2012,
  motorVersao: "1.0",
  codigo: "M10",
  custo: 9000,
  preco: 16000,
});
const V14 = variante({
  id: "bbbbbbbb-0000-0000-0000-000000000002",
  anoDe: 2012,
  anoAte: 2012,
  motorVersao: "1.4",
  codigo: "M14",
  custo: 11000,
  preco: 18000,
});

describe("SKU na voz: resolução no servidor", () => {
  it("1 variante pro carro → resolve sozinho (preço/custo/código da variante)", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V2012, V2013] }),
      intent({ ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBe(V2012.id);
    expect(resolvidos[0]?.precoCentavos).toBe(16000);
    expect(resolvidos[0]?.custoCentavos).toBe(9000);
    expect(cartao.itens[0]?.codigo).toBe("ONX12");
    expect(cartao.itens[0]?.opcoes).toBeNull();
  });

  it("variante resolvida volta no intent do cartão (editor abre com a peça marcada)", () => {
    const { cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V2012, V2013] }),
      intent({ ano: 2012 }),
    );
    // Auto-resolveu pra V2012 → o intent do cartão carrega o varianteId, pro
    // modal "Corrigir" já abrir com a peça selecionada.
    expect(cartao.intent.itens[0]?.varianteId).toBe(V2012.id);
  });

  it("ambíguo → intent do cartão fica sem variante (card pede a escolha)", () => {
    const { cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V10, V14] }),
      intent({ ano: 2012 }),
    );
    expect(cartao.intent.itens[0]?.varianteId).toBeNull();
  });

  it("várias variantes (motor) → pede escolha, usa preço padrão até escolher", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V10, V14] }),
      intent({ ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBeNull();
    expect(cartao.itens[0]?.opcoes).toHaveLength(2);
    expect(resolvidos[0]?.precoCentavos).toBe(15000); // preço genérico (fallback)
  });

  it("usuário escolhe a versão → resolve aquela variante", () => {
    const { resolvidos } = processar(
      ctx({ skuAtivo: true, variantes: [V10, V14] }),
      intent({ ano: 2012, varianteId: V14.id }),
    );
    expect(resolvidos[0]?.varianteId).toBe(V14.id);
    expect(resolvidos[0]?.precoCentavos).toBe(18000);
  });

  it("carro SEM marca (só 'Onix 2012') casa pela variante Chevrolet Onix 2012", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V2012, V2013] }),
      intent({ marca: null, ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBe(V2012.id);
    expect(resolvidos[0]?.precoCentavos).toBe(16000);
    expect(cartao.itens[0]?.codigo).toBe("ONX12");
  });

  it("tolera erro de transcrição no modelo ('Onyx' casa com 'Onix')", () => {
    const { resolvidos } = processar(
      ctx({ skuAtivo: true, variantes: [V2012, V2013] }),
      intent({ marca: null, modelo: "Onyx", ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBe(V2012.id);
    expect(resolvidos[0]?.precoCentavos).toBe(16000);
  });

  it("marca informada e diferente da variante NÃO casa (desempate)", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V2012] }),
      intent({ marca: "Fiat", modelo: "Onix", ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBeNull();
    expect(cartao.itens[0]?.semVariante).toBe(true);
  });

  it("sem variante pro carro → preço padrão + semVariante (não trava)", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: true, variantes: [V2012, V2013] }),
      intent({ ano: 2015 }),
    );
    expect(resolvidos[0]?.varianteId).toBeNull();
    expect(resolvidos[0]?.precoCentavos).toBe(15000);
    expect(cartao.itens[0]?.semVariante).toBe(true);
  });

  it("SKU desligado → comportamento de sempre (ignora variantes)", () => {
    const { resolvidos, cartao } = processar(
      ctx({ skuAtivo: false, variantes: [V2012] }),
      intent({ ano: 2012 }),
    );
    expect(resolvidos[0]?.varianteId).toBeNull();
    expect(resolvidos[0]?.precoCentavos).toBe(15000);
    expect(cartao.itens[0]?.codigo).toBeNull();
  });

  it("funcionário: aplica preço da variante, mas custo/lucro ficam escondidos", () => {
    const { cartao } = processar(
      ctx({ papel: "funcionario", skuAtivo: true, variantes: [V2012] }),
      intent({ ano: 2012 }),
    );
    expect(cartao.itens[0]?.precoCentavos).toBe(16000);
    expect(cartao.itens[0]?.codigo).toBe("ONX12");
    expect(cartao.mostrarDinheiro).toBe(false);
    expect(cartao.custoTotalCentavos).toBe(0);
    expect(cartao.lucroCentavos).toBe(0);
  });
});
