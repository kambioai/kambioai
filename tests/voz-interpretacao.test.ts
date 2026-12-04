import { describe, expect, it } from "vitest";

import { JSON_SCHEMA } from "@/lib/ia/cliente";
import { respostaIaSchema, validarRespostaIa } from "@/lib/ia/schema";
import { intentDaResposta, processar, type Contexto } from "@/server/voz-core";

// Blindagem da VOZ (PLAN-3 Fase 1). A interpretação viva (Whisper + LLM) não dá
// pra testar barato, mas as funções PURAS do servidor — que decidem orçamento vs
// OS, preço do catálogo, e o que o funcionário NÃO vê — dão. Estes testes
// travam o comportamento nos DOIS perfis pra a voz não "quebrar de novo"
// silenciosamente numa mudança futura.

const ID_PASTILHA = "11111111-1111-1111-1111-111111111111";
const ID_ALINHAMENTO = "22222222-2222-2222-2222-222222222222";

function contexto(papel: "patrao" | "funcionario"): Contexto {
  return {
    papel,
    empresaId: "empresa-teste",
    userId: "user-teste",
    catalogo: [
      {
        id: ID_PASTILHA,
        nome: "Pastilha de freio",
        tipo: "produto",
        custo: 8000, // R$ 80
        preco: 15000, // R$ 150
      },
      {
        id: ID_ALINHAMENTO,
        nome: "Alinhamento",
        tipo: "servico",
        custo: 0,
        preco: 7000, // R$ 70
      },
    ],
    itensContexto: [],
    veiculos: [],
    taxas: [{ forma: "credito", parcelas: 2, percentual: 5 }],
    skuAtivo: false,
    variantesPorItem: {},
  };
}

describe("intentDaResposta — orçamento vs OS", () => {
  it("com pagamento vira OS entregue (paga)", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_paga",
        veiculo: { placa: "ABC1D23", modelo: "Gol", confianca: 0.9 },
        itens: [{ item_id: ID_PASTILHA, quantidade: 1, custo_avulso: null }],
        pagamento: { forma: "credito", parcelas: 2 },
      }),
    );
    expect(intent.status).toBe("entregue");
    expect(intent.forma).toBe("credito");
    expect(intent.placa).toBe("ABC1D23");
  });

  it("sem pagamento vira orçamento", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        veiculo: { placa: "ABC1D23", confianca: null },
        itens: [{ item_id: ID_PASTILHA, quantidade: 1, custo_avulso: null }],
        pagamento: null,
      }),
    );
    expect(intent.status).toBe("orcamento");
    expect(intent.forma).toBeNull();
  });

  it("os_atualizar mantém o status falado (ou em_servico)", () => {
    const comStatus = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_atualizar",
        status: "pronto",
        veiculo: { placa: "ABC1D23", confianca: null },
      }),
    );
    expect(comStatus.status).toBe("pronto");

    const semStatus = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_atualizar",
        veiculo: { placa: "ABC1D23", confianca: null },
      }),
    );
    expect(semStatus.status).toBe("em_servico");
  });

  it("junta itens do catálogo e fora do catálogo", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        itens: [{ item_id: ID_PASTILHA, quantidade: 2, custo_avulso: null }],
        itens_fora_do_catalogo: [
          { descricao: "Cabo de embreagem", preco: 120, custo: 60 },
        ],
      }),
    );
    expect(intent.itens).toHaveLength(2);
    expect(intent.itens[0]?.itemId).toBe(ID_PASTILHA);
    expect(intent.itens[1]?.itemId).toBeNull();
    expect(intent.itens[1]?.descricao).toBe("Cabo de embreagem");
  });
});

describe("processar — placa E itens juntos (o cenário do bug #6)", () => {
  const intent = intentDaResposta(
    respostaIaSchema.parse({
      intencao: "os_paga",
      veiculo: { placa: "abc1d23", modelo: "Gol", confianca: 0.9 },
      itens: [
        { item_id: ID_PASTILHA, quantidade: 1, custo_avulso: null },
        { item_id: ID_ALINHAMENTO, quantidade: 1, custo_avulso: null },
      ],
      total_falado: 350,
      pagamento: { forma: "credito", parcelas: 2 },
    }),
  );

  it("patrão: placa em maiúsculas + os dois itens + preço do catálogo", () => {
    const { cartao } = processar(contexto("patrao"), intent);
    expect(cartao.placa).toBe("ABC1D23"); // sempre maiúsculas
    expect(cartao.itens).toHaveLength(2); // placa NÃO engole os itens
    expect(cartao.itens[0]?.precoCentavos).toBe(15000);
    expect(cartao.itens[1]?.precoCentavos).toBe(7000);
    expect(cartao.mostrarDinheiro).toBe(true);
  });

  it("patrão: total falado + taxa e lucro calculados no servidor", () => {
    const { cartao } = processar(contexto("patrao"), intent);
    expect(cartao.totalCentavos).toBe(35000); // usa o total falado (R$ 350)
    expect(cartao.custoTotalCentavos).toBe(8000);
    expect(cartao.taxaCentavos).toBe(1750); // 5% de 350
    expect(cartao.lucroCentavos).toBe(35000 - 8000 - 1750);
  });

  it("funcionário: nunca vê custo/taxa/lucro e ignora o total falado", () => {
    const { cartao } = processar(contexto("funcionario"), intent);
    expect(cartao.mostrarDinheiro).toBe(false);
    expect(cartao.custoTotalCentavos).toBe(0);
    expect(cartao.taxaCentavos).toBe(0);
    expect(cartao.lucroCentavos).toBe(0);
    // ignora o R$ 350 falado → usa a soma dos itens do catálogo
    expect(cartao.totalCentavos).toBe(15000 + 7000);
    // mas VÊ o preço de venda de cada item
    expect(cartao.itens[0]?.precoCentavos).toBe(15000);
  });
});

describe("processar — avisos e itens fora do catálogo", () => {
  it("avisa quando não reconheceu nenhum item", () => {
    const intent = intentDaResposta(respostaIaSchema.parse({ intencao: "os_abrir" }));
    const { cartao } = processar(contexto("patrao"), intent);
    expect(cartao.avisos.some((a) => a.includes("Não reconheci nenhum item"))).toBe(
      true,
    );
  });

  it("item fora do catálogo é marcado e avisado; funcionário não define preço", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        itens_fora_do_catalogo: [
          { descricao: "Cabo de embreagem", preco: 120, custo: 60 },
        ],
      }),
    );
    const patrao = processar(contexto("patrao"), intent).cartao;
    expect(patrao.itens[0]?.foraDoCatalogo).toBe(true);
    expect(patrao.avisos.some((a) => a.includes("não está no catálogo"))).toBe(true);
    expect(patrao.itens[0]?.precoCentavos).toBe(12000); // patrão pode informar

    const func = processar(contexto("funcionario"), intent).cartao;
    expect(func.itens[0]?.precoCentavos).toBe(0); // funcionário NÃO define preço
  });
});

describe("schema de saída da IA (Structured Outputs)", () => {
  it("NÃO exige a transcrição (evita o eco que truncava o JSON → 'não entendi')", () => {
    const props = Object.keys(JSON_SCHEMA.schema.properties);
    expect(props).not.toContain("transcricao");
    // strict mode: tudo que está em properties tem que estar em required.
    expect([...JSON_SCHEMA.schema.required].sort()).toEqual([...props].sort());
  });

  it("aceita a resposta da IA mesmo sem a transcrição (o servidor preenche)", () => {
    const r = validarRespostaIa({
      intencao: "os_paga",
      veiculo: { placa: "ABC1D23", modelo: "Gol", confianca: 0.9 },
      itens: [{ item_id: ID_PASTILHA, quantidade: 1, custo_avulso: null }],
      itens_fora_do_catalogo: [],
      total_falado: null,
      pagamento: { forma: "pix", parcelas: null },
      status: null,
      cliente: null,
      lembrete: null,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.dados.transcricao).toBe("");
  });

  it("o veículo no schema de saída inclui marca/ano/km (Fase 6)", () => {
    const props = Object.keys(JSON_SCHEMA.schema.properties.veiculo.properties);
    expect(props).toContain("marca");
    expect(props).toContain("ano");
    expect(props).toContain("km");
  });
});

describe("veículo: marca, modelo, ano, km (PLAN-3 Fase 6)", () => {
  it("intentDaResposta leva marca/modelo/ano/km pro intent", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        veiculo: {
          placa: "ABC1D23",
          modelo: "CG 160",
          marca: "Honda",
          ano: 2015,
          km: 45000,
          confianca: null,
        },
      }),
    );
    expect(intent.marca).toBe("Honda");
    expect(intent.modelo).toBe("CG 160");
    expect(intent.ano).toBe(2015);
    expect(intent.km).toBe(45000);
  });

  it("processar leva marca/ano/km pro cartão (placa em maiúsculas)", () => {
    const intent = intentDaResposta(
      respostaIaSchema.parse({
        intencao: "os_abrir",
        veiculo: {
          placa: "abc1d23",
          modelo: "CG 160",
          marca: "Honda",
          ano: 2015,
          km: 45000,
          confianca: null,
        },
      }),
    );
    const { cartao } = processar(contexto("patrao"), intent);
    expect(cartao.placa).toBe("ABC1D23");
    expect(cartao.marca).toBe("Honda");
    expect(cartao.ano).toBe(2015);
    expect(cartao.km).toBe(45000);
  });

  it("marca/ano/km são null quando não ditos", () => {
    const r = validarRespostaIa({
      intencao: "os_abrir",
      veiculo: { placa: "ABC1D23", confianca: null },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dados.veiculo?.marca).toBeNull();
      expect(r.dados.veiculo?.ano).toBeNull();
      expect(r.dados.veiculo?.km).toBeNull();
    }
  });
});
