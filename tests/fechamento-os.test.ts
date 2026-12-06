import { describe, expect, it } from "vitest";

import {
  montarOsFechadas,
  type LinhaFechamentoOS,
} from "@/lib/dados/fechamento-os";

// PLAN-5 Fase 3 — "Por quem registrou": cada OS com placa+modelo, autor e valor.

const autores = new Map<string, string>([
  ["u-func", "João"],
  ["u-patrao", "Patrão"],
]);

function linha(p: Partial<LinhaFechamentoOS> & { id: string }): LinhaFechamentoOS {
  return {
    total: 10000,
    forma_pagamento: "dinheiro",
    parcelas: 1,
    criado_em: "2026-12-05T10:00:00-03:00",
    autor_id: "u-func",
    veiculos: { placa: "ABC1D23", modelo: "Corsa" },
    clientes: { nome: "Maria" },
    ...p,
  };
}

describe("montarOsFechadas", () => {
  it("traz placa, modelo, cliente, autor, forma, parcelas e valor de cada OS", () => {
    const r = montarOsFechadas([linha({ id: "os1", total: 35000 })], autores);
    expect(r).toEqual([
      {
        osId: "os1",
        placa: "ABC1D23",
        modelo: "Corsa",
        cliente: "Maria",
        autor: "João",
        forma: "dinheiro",
        parcelas: 1,
        totalCentavos: 35000,
      },
    ]);
  });

  it("repassa a forma e as parcelas de cada OS (crédito 3x, null)", () => {
    const r = montarOsFechadas(
      [
        linha({ id: "cred", forma_pagamento: "credito", parcelas: 3 }),
        linha({ id: "sem", forma_pagamento: null, parcelas: null }),
      ],
      autores,
    );
    const porId = new Map(r.map((o) => [o.osId, o]));
    expect(porId.get("cred")?.forma).toBe("credito");
    expect(porId.get("cred")?.parcelas).toBe(3);
    expect(porId.get("sem")?.forma).toBeNull();
    expect(porId.get("sem")?.parcelas).toBeNull();
  });

  it("cliente nulo (venda de balcão) vira null", () => {
    const r = montarOsFechadas([linha({ id: "b", clientes: null })], autores);
    expect(r[0]?.cliente).toBeNull();
  });

  it("ordena da mais recente pra mais antiga", () => {
    const r = montarOsFechadas(
      [
        linha({ id: "velha", criado_em: "2026-12-05T08:00:00-03:00" }),
        linha({ id: "nova", criado_em: "2026-12-05T18:00:00-03:00" }),
      ],
      autores,
    );
    expect(r.map((o) => o.osId)).toEqual(["nova", "velha"]);
  });

  it("OS do patrão mostra o nome do patrão (não fica em branco)", () => {
    const r = montarOsFechadas(
      [linha({ id: "os1", autor_id: "u-patrao" })],
      autores,
    );
    expect(r[0]?.autor).toBe("Patrão");
  });

  it("sem veículo (venda de balcão): placa/modelo nulos", () => {
    const r = montarOsFechadas(
      [linha({ id: "balcao", veiculos: null })],
      autores,
    );
    expect(r[0]?.placa).toBeNull();
    expect(r[0]?.modelo).toBeNull();
  });

  it("autor desconhecido ou nulo vira '—'", () => {
    const r = montarOsFechadas(
      [
        linha({ id: "a", autor_id: null }),
        linha({ id: "b", autor_id: "fantasma" }),
      ],
      autores,
    );
    expect(r.every((o) => o.autor === "—")).toBe(true);
  });
});
