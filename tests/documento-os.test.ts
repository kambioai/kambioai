import { describe, expect, it } from "vitest";

import { JSON_SCHEMA } from "@/lib/ia/cliente";
import { respostaIaSchema } from "@/lib/ia/schema";
import { montarOSDocumento, type LinhaOSDocumento } from "@/lib/os/documento";
import { montarComprovante } from "@/lib/pdf/comprovante";
import { intentDaResposta, processar, type Contexto } from "@/server/voz-core";

import { hoje, oficinaVazia } from "./apoio-pdf";

// PLAN-11 Fase 1 — PDF e nota usam o que foi SALVO na venda, nunca o catálogo.

const linha: LinhaOSDocumento = {
  id: "os-1",
  numero: 42,
  criado_em: "2026-12-10T13:00:00Z",
  entregue_em: null,
  status: "entregue",
  forma_pagamento: "credito",
  parcelas: 2,
  total: 35000, // patrão fechou por R$ 350; os itens somam R$ 380
  relato: "Barulho ao frear",
  observacoes: "Pneu gasto",
  veiculos: {
    placa: "ABC1D23",
    marca: "Honda",
    modelo: "CG 160",
    ano: 2015,
    km: 45000,
    clientes: { nome: "João", cpf: "12345678900", telefone: "17999998888" },
  },
  os_itens: [
    { descricao: "Pastilha", quantidade: 1, preco: 15000, tipo: "produto", catalogo_variantes: { codigo: "ONX-12" } },
    { descricao: "Alinhamento", quantidade: 1, preco: 20000, tipo: "servico", catalogo_variantes: null },
    { descricao: "Item antigo", quantidade: 1, preco: 3000, tipo: null, catalogo_variantes: null },
  ],
};

function comprovante(l: LinhaOSDocumento) {
  return montarComprovante({ oficina: oficinaVazia, os: montarOSDocumento(l), recibo: false, hoje });
}

describe("OS como documento", () => {
  it("leva preço, tipo, código e total salvos", () => {
    const d = montarOSDocumento(linha);
    expect(d.itens.map((i) => i.precoCentavos)).toEqual([15000, 20000, 3000]);
    expect(d.itens.map((i) => i.tipo)).toEqual(["produto", "servico", null]);
    expect(d.itens[0]?.codigo).toBe("ONX-12");
    expect(d.totalCentavos).toBe(35000);
    expect(d.cliente).toEqual({ nome: "João", documento: "12345678900", telefone: "17999998888" });
    expect(d).toMatchObject({ numero: 42, criadoEm: "2026-12-10T13:00:00Z", entregueEm: null, relato: "Barulho ao frear", observacoes: "Pneu gasto" });
  });

  it("mostra o total cobrado e a diferença como ajuste", () => {
    const c = comprovante(linha);
    expect(c.totalCentavos).toBe(35000);
    expect(c.ajusteCentavos).toBe(-3000);
    // Avulso a definir conta junto das peças.
    expect(c.pecasCentavos).toBe(18000);
    expect(c.servicosCentavos).toBe(20000);
  });

  it("sem diferença, o ajuste é zero", () => {
    expect(comprovante({ ...linha, total: 38000 }).ajusteCentavos).toBe(0);
  });

  it("venda de balcão (sem veículo) também monta", () => {
    const d = montarOSDocumento({ ...linha, veiculos: null });
    expect(d.placa).toBeNull();
    expect(d.cliente).toBeNull();
  });
});

describe("tipo do item avulso", () => {
  const ID = "11111111-1111-1111-1111-111111111111";
  const ctx: Contexto = {
    papel: "patrao",
    empresaId: "e",
    userId: "u",
    catalogo: [{ id: ID, nome: "Alinhamento", tipo: "servico", custo: 0, preco: 8000 }],
    itensContexto: [],
    veiculos: [],
    taxas: [],
    skuAtivo: false,
    variantesPorItem: {},
  };

  it("vem da IA no avulso, do catálogo no item cadastrado, e null fica a definir", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        itens: [{ item_id: ID, quantidade: 1 }],
        itens_fora_do_catalogo: [
          { descricao: "Solda no escapamento", preco: 90, tipo: "servico" },
          { descricao: "Coisa", preco: 10 },
        ],
      }),
    );
    const { cartao } = processar(ctx, intent);
    expect(cartao.itens.map((i) => i.tipo)).toEqual(["servico", "servico", null]);
  });

  it("item do catálogo ignora um tipo diferente vindo da tela", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({ intencao: "os_abrir", itens: [{ item_id: ID, quantidade: 1 }] }),
    );
    const primeiro = intent.itens[0];
    if (!primeiro) throw new Error("sem item");
    primeiro.tipo = "produto";
    expect(processar(ctx, intent).resolvidos[0]?.tipo).toBe("servico");
  });

  it("o esquema estrito da IA exige todos os campos do avulso", () => {
    const fora = JSON_SCHEMA.schema.properties.itens_fora_do_catalogo.items;
    expect([...fora.required].sort()).toEqual(Object.keys(fora.properties).sort());
  });
});
