import { describe, expect, it } from "vitest";

import { formatarReais } from "@/lib/dinheiro/calculo";
import {
  rotuloVeiculo,
  textoOsPaga,
  textoStatus,
} from "@/lib/notificacoes/texto";

// PLAN-5 Fase 2 — textos dos avisos de OS (modelo + placa + valor).
// O valor é montado com formatarReais pra casar o espaço do "R$" do Intl.

describe("rotuloVeiculo", () => {
  it("junta modelo + placa quando há os dois", () => {
    expect(rotuloVeiculo({ placa: "ABC1D23", modelo: "Corsa" })).toBe(
      "Corsa ABC1D23",
    );
  });

  it("usa só a placa quando não há modelo", () => {
    expect(rotuloVeiculo({ placa: "ABC1D23", modelo: null })).toBe("ABC1D23");
    expect(rotuloVeiculo({ placa: "ABC1D23", modelo: "  " })).toBe("ABC1D23");
  });

  it("é null quando não há placa (venda de balcão)", () => {
    expect(rotuloVeiculo({ placa: null, modelo: null })).toBeNull();
    expect(rotuloVeiculo({ placa: null, modelo: "Corsa" })).toBeNull();
  });
});

describe("textoOsPaga", () => {
  it("mostra modelo + placa + valor recebido", () => {
    expect(textoOsPaga({ placa: "ABC1D23", modelo: "Corsa" }, 35000)).toBe(
      `Corsa ABC1D23 — recebido ${formatarReais(35000)}`,
    );
  });

  it("sem veículo vira venda de balcão", () => {
    expect(textoOsPaga({ placa: null, modelo: null }, 35000)).toBe(
      `Venda no balcão — ${formatarReais(35000)}`,
    );
  });

  it("só placa quando não há modelo", () => {
    expect(textoOsPaga({ placa: "XYZ9A88", modelo: null }, 12000)).toBe(
      `XYZ9A88 — recebido ${formatarReais(12000)}`,
    );
  });
});

describe("textoStatus", () => {
  it("mostra modelo + placa + status", () => {
    expect(textoStatus({ placa: "ABC1D23", modelo: "Corsa" }, "pronto")).toBe(
      "Corsa ABC1D23 agora está Pronto",
    );
  });

  it("sem veículo usa 'Uma OS'", () => {
    expect(textoStatus({ placa: null, modelo: null }, "entregue")).toBe(
      "Uma OS agora está Entregue",
    );
  });
});
