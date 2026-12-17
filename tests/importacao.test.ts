import { describe, expect, it } from "vitest";

import {
  LIMITE_LINHAS,
  detectarSeparador,
  dinheiroParaCentavos,
  importarPlanilha,
  paraInteiro,
} from "@/lib/importacao/parse";

// Importação de catálogo por planilha (PLAN-8, Fase 1): biblioteca pura.

describe("dinheiro → centavos", () => {
  it("aceita os formatos comuns (BR e US) e R$", () => {
    expect(dinheiroParaCentavos("45,00")).toBe(4500);
    expect(dinheiroParaCentavos("45")).toBe(4500);
    expect(dinheiroParaCentavos("45.90")).toBe(4590);
    expect(dinheiroParaCentavos("R$ 1.234,56")).toBe(123456);
    expect(dinheiroParaCentavos("0")).toBe(0);
    expect(dinheiroParaCentavos("  90,00 ")).toBe(9000);
  });
  it("vazio ou inválido vira null", () => {
    expect(dinheiroParaCentavos("")).toBeNull();
    expect(dinheiroParaCentavos("abc")).toBeNull();
    expect(dinheiroParaCentavos("-5")).toBeNull();
  });
});

describe("inteiro", () => {
  it("lê inteiros e milhar com ponto; vazio/invalid = null", () => {
    expect(paraInteiro("10")).toBe(10);
    expect(paraInteiro("1.000")).toBe(1000);
    expect(paraInteiro("")).toBeNull();
    expect(paraInteiro("2,5")).toBeNull();
  });
});

describe("separador", () => {
  it("detecta ; e ,", () => {
    expect(detectarSeparador("nome;tipo;custo")).toBe(";");
    expect(detectarSeparador("nome,tipo,custo")).toBe(",");
  });
});

describe("importar — modelo simples", () => {
  it("lê itens e converte dinheiro em centavos", () => {
    const csv = [
      "nome;tipo;custo;preco;estoque;estoque_minimo",
      "Pastilha;produto;45,00;90,00;10;2",
      "Troca de óleo;servico;0;50,00;;",
    ].join("\n");
    const r = importarPlanilha(csv);
    expect(r.modelo).toBe("simples");
    expect(r.erros).toHaveLength(0);
    expect(r.itens).toHaveLength(2);
    expect(r.itens[0]).toMatchObject({
      nome: "Pastilha",
      tipo: "produto",
      custoCentavos: 4500,
      precoCentavos: 9000,
      estoque: 10,
      estoqueMinimo: 2,
    });
    // serviço não tem estoque
    expect(r.itens[1]).toMatchObject({ tipo: "servico", precoCentavos: 5000, estoque: 0, estoqueMinimo: 0 });
  });

  it("aceita separador vírgula e cabeçalho com acento/maiúscula", () => {
    const csv = ["NOME,Tipo,Custo,Preço,Estoque,Estoque_minimo", "Filtro,produto,12,28,5,1"].join("\n");
    const r = importarPlanilha(csv);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ nome: "Filtro", custoCentavos: 1200, precoCentavos: 2800 });
  });

  it("coleta erros por linha e mantém as linhas válidas", () => {
    const csv = [
      "nome;tipo;custo;preco;estoque;estoque_minimo",
      ";produto;10;20;1;1", // nome vazio → linha 2
      "Item ok;produto;10;20;5;1", // ok → linha 3
      "Item sem preço;produto;10;;5;1", // preço vazio → linha 4
      "Item tipo errado;xpto;10;20;5;1", // tipo inválido → linha 5
    ].join("\n");
    const r = importarPlanilha(csv);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]!.nome).toBe("Item ok");
    expect(r.erros.map((e) => e.linha)).toEqual([2, 4, 5]);
    expect(r.erros[0]!.coluna).toBe("nome");
    expect(r.erros[1]!.coluna).toBe("preco");
    expect(r.erros[2]!.coluna).toBe("tipo");
  });

  it("ignora linhas totalmente vazias", () => {
    const csv = ["nome;tipo;custo;preco;estoque;estoque_minimo", "", "Item;produto;1;2;3;1", ";;;;;"].join("\n");
    const r = importarPlanilha(csv);
    expect(r.itens).toHaveLength(1);
    expect(r.erros).toHaveLength(0);
  });
});

describe("importar — modelo variantes", () => {
  it("agrupa variantes pelo mesmo produto", () => {
    const csv = [
      "produto;tipo;marca;modelo;ano_de;ano_ate;motor;codigo;custo;preco;estoque;estoque_minimo",
      "Pastilha de freio;produto;Bosch;Gol;2010;2016;1.0;BB1234;45,00;90,00;10;2",
      "Pastilha de freio;produto;Bosch;Onix;2017;2023;1.4;BB5678;50,00;95,00;8;2",
      "Filtro de ar;produto;Tecfil;Gol;2010;2016;1.0;ARL1020;18,00;39,00;12;3",
    ].join("\n");
    const r = importarPlanilha(csv);
    expect(r.modelo).toBe("variantes");
    expect(r.erros).toHaveLength(0);
    expect(r.itens).toHaveLength(2);
    const pastilha = r.itens[0]!;
    expect(pastilha.nome).toBe("Pastilha de freio");
    expect(pastilha.variantes).toHaveLength(2);
    expect(pastilha.variantes[0]).toMatchObject({
      marca: "Bosch",
      modelo: "Gol",
      anoDe: 2010,
      anoAte: 2016,
      motorVersao: "1.0",
      codigo: "BB1234",
      custoCentavos: 4500,
      precoCentavos: 9000,
    });
    // item "pai" herda a 1ª variante
    expect(pastilha.custoCentavos).toBe(4500);
  });

  it("exige marca e modelo; valida ano de 4 dígitos", () => {
    const csv = [
      "produto;marca;modelo;ano_de;ano_ate;preco",
      "X;;Gol;2010;2016;90,00", // marca vazia → linha 2
      "Y;Bosch;;2010;2016;90,00", // modelo vazio → linha 3
      "Z;Bosch;Gol;20;2016;90,00", // ano inválido → linha 4
      "W;Bosch;Gol;2010;2016;90,00", // ok → linha 5
    ].join("\n");
    const r = importarPlanilha(csv);
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]!.nome).toBe("W");
    expect(r.erros.map((e) => e.coluna)).toEqual(["marca", "modelo", "ano_de"]);
  });
});

describe("limite de linhas", () => {
  it(`recusa acima de ${LIMITE_LINHAS} linhas`, () => {
    const linhas = ["nome;tipo;custo;preco;estoque;estoque_minimo"];
    for (let i = 0; i < LIMITE_LINHAS + 1; i++) linhas.push(`Item ${i};produto;1;2;3;1`);
    const r = importarPlanilha(linhas.join("\n"));
    expect(r.itens).toHaveLength(0);
    expect(r.erros).toHaveLength(1);
    expect(r.erros[0]!.mensagem).toContain("limite");
  });
});
