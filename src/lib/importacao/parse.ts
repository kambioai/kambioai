// Importação de catálogo/estoque por planilha CSV (PLAN-8). Tudo PURO e
// testável: lê o texto do CSV, normaliza (dinheiro → centavos, inteiros,
// cabeçalho sem acento), agrupa variantes e coleta erros por linha. NÃO toca
// banco nem tela — a gravação e a permissão ficam na camada de servidor.
//
// Regras do CLAUDE.md: dinheiro em centavos, pt-BR, validação antes de gravar.

export type TipoItem = "produto" | "servico";

export interface VarianteImportada {
  marca: string;
  modelo: string;
  anoDe: number | null;
  anoAte: number | null;
  motorVersao: string | null;
  codigo: string | null;
  custoCentavos: number;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
}

export interface ItemImportado {
  nome: string;
  tipo: TipoItem;
  custoCentavos: number;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
  variantes: VarianteImportada[]; // vazio no modelo A
}

export interface ErroLinha {
  linha: number; // número da linha no arquivo (1 = cabeçalho)
  coluna?: string;
  mensagem: string;
}

export interface ResultadoImportacao {
  modelo: "simples" | "variantes";
  itens: ItemImportado[];
  erros: ErroLinha[];
  totalLinhas: number; // linhas de dados lidas (sem o cabeçalho)
}

/** Acima disso recusamos o arquivo (performance + timeout da gravação). */
export const LIMITE_LINHAS = 2000;

/** Remove acento, espaços das pontas e caixa — para casar cabeçalhos. */
export function chaveCabecalho(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

/** Detecta o separador do CSV pela linha de cabeçalho: ";" (Excel pt-BR) ou ",". */
export function detectarSeparador(primeiraLinha: string): ";" | "," {
  const pontoEVirgula = (primeiraLinha.match(/;/g) ?? []).length;
  const virgula = (primeiraLinha.match(/,/g) ?? []).length;
  return pontoEVirgula >= virgula && pontoEVirgula > 0 ? ";" : ",";
}

/**
 * Dinheiro → centavos (inteiro). Aceita "45", "45,90", "45.90", "R$ 1.234,56".
 * Padrão BR: a VÍRGULA é o separador decimal; o ponto é milhar. Quando só há
 * ponto, ele é tratado como decimal (compatível com exportações em formato US).
 * Vazio → null; valor inválido ou negativo → null.
 */
export function dinheiroParaCentavos(bruto: string): number | null {
  let s = (bruto ?? "").replace(/r\$/i, "").replace(/\s/g, "").trim();
  if (s === "") return null;
  if (s.includes(",")) {
    // vírgula decimal: remove pontos de milhar e troca a vírgula por ponto
    s = s.replace(/\./g, "").replace(",", ".");
  }
  if (!/^\d*\.?\d+$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Inteiro não-negativo. Aceita milhar com ponto ("1.000"). Vazio → null. */
export function paraInteiro(bruto: string): number | null {
  const s = (bruto ?? "").replace(/\./g, "").replace(/\s/g, "").trim();
  if (s === "") return null;
  if (!/^\d+$/.test(s)) return null;
  return parseInt(s, 10);
}

/** Ano (4 dígitos) ou null se vazio; NaN-marcador (undefined) se inválido. */
function paraAno(bruto: string): number | null | undefined {
  const s = (bruto ?? "").trim();
  if (s === "") return null;
  if (!/^\d{4}$/.test(s)) return undefined; // inválido
  return parseInt(s, 10);
}

/** Parser CSV mínimo: respeita aspas duplas e aspas escapadas (""). */
export function parseCsv(texto: string, sep: string): string[][] {
  const linhas: string[][] = [];
  let campo = "";
  let linha: string[] = [];
  let aspas = false;
  const t = texto.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          aspas = false;
        }
      } else {
        campo += c;
      }
    } else if (c === '"') {
      aspas = true;
    } else if (c === sep) {
      linha.push(campo);
      campo = "";
    } else if (c === "\n") {
      linha.push(campo);
      linhas.push(linha);
      linha = [];
      campo = "";
    } else {
      campo += c;
    }
  }
  if (campo !== "" || linha.length > 0) {
    linha.push(campo);
    linhas.push(linha);
  }
  return linhas;
}

function linhaVazia(cols: string[]): boolean {
  return cols.every((c) => (c ?? "").trim() === "");
}

function normalizarTipo(bruto: string): TipoItem | null {
  const k = chaveCabecalho(bruto);
  if (k === "") return "produto"; // default
  if (k === "produto" || k === "servico") return k;
  return null; // inválido
}

/**
 * Lê o CSV inteiro e devolve os itens normalizados + os erros por linha.
 * Decide o modelo pelo cabeçalho: se houver "marca"/"modelo", é o modelo de
 * variantes (peças por carro/ano); senão, o modelo simples.
 */
export function importarPlanilha(texto: string): ResultadoImportacao {
  const limpo = (texto ?? "").replace(/^﻿/, "");
  const primeiraLinha = limpo.split(/\r\n?|\n/, 1)[0] ?? "";
  const sep = detectarSeparador(primeiraLinha);
  const linhas = parseCsv(limpo, sep);

  const erros: ErroLinha[] = [];

  if (linhas.length === 0) {
    return { modelo: "simples", itens: [], erros: [{ linha: 1, mensagem: "A planilha está vazia." }], totalLinhas: 0 };
  }

  const cabecalho = linhas[0]!.map(chaveCabecalho);
  const idx = (nome: string): number => cabecalho.indexOf(nome);
  const temVariantes = idx("marca") >= 0 || idx("modelo") >= 0;
  const modelo = temVariantes ? "variantes" : "simples";

  const dados = linhas.slice(1).filter((l) => !linhaVazia(l));
  if (dados.length > LIMITE_LINHAS) {
    return {
      modelo,
      itens: [],
      erros: [
        {
          linha: 1,
          mensagem: `A planilha tem ${dados.length} linhas. O limite por importação é ${LIMITE_LINHAS}. Divida em arquivos menores.`,
        },
      ],
      totalLinhas: dados.length,
    };
  }

  // A coluna de nome do item é "nome" (modelo simples) ou "produto" (variantes).
  const idxNome = idx("nome") >= 0 ? idx("nome") : idx("produto");

  const campo = (l: string[], nome: string): string => {
    const i = idx(nome);
    return i >= 0 ? (l[i] ?? "").trim() : "";
  };

  if (!temVariantes) {
    const itens: ItemImportado[] = [];
    dados.forEach((l, i) => {
      const linhaArq = i + 2; // +1 do cabeçalho, +1 base-1
      const nome = (idxNome >= 0 ? l[idxNome] ?? "" : "").trim();
      if (nome === "") {
        erros.push({ linha: linhaArq, coluna: "nome", mensagem: "O nome do produto está vazio." });
        return;
      }
      const tipo = normalizarTipo(campo(l, "tipo"));
      if (tipo === null) {
        erros.push({ linha: linhaArq, coluna: "tipo", mensagem: "'tipo' precisa ser produto ou servico." });
        return;
      }
      const preco = dinheiroParaCentavos(campo(l, "preco"));
      if (preco === null) {
        erros.push({ linha: linhaArq, coluna: "preco", mensagem: "O preço de venda está vazio ou inválido." });
        return;
      }
      const custo = dinheiroParaCentavos(campo(l, "custo")) ?? 0;
      const ehProduto = tipo === "produto";
      itens.push({
        nome,
        tipo,
        custoCentavos: custo,
        precoCentavos: preco,
        estoque: ehProduto ? paraInteiro(campo(l, "estoque")) ?? 0 : 0,
        estoqueMinimo: ehProduto ? paraInteiro(campo(l, "estoque_minimo")) ?? 0 : 0,
        variantes: [],
      });
    });
    return { modelo, itens, erros, totalLinhas: dados.length };
  }

  // Modelo de variantes: agrupa por nome do produto (preservando a ordem).
  const grupos = new Map<string, ItemImportado>();
  const ordem: string[] = [];
  dados.forEach((l, i) => {
    const linhaArq = i + 2;
    const nome = (idxNome >= 0 ? l[idxNome] ?? "" : "").trim();
    if (nome === "") {
      erros.push({ linha: linhaArq, coluna: "produto", mensagem: "O nome do produto está vazio." });
      return;
    }
    const marca = campo(l, "marca");
    const modeloCarro = campo(l, "modelo");
    if (marca === "") {
      erros.push({ linha: linhaArq, coluna: "marca", mensagem: "A marca da peça está vazia." });
      return;
    }
    if (modeloCarro === "") {
      erros.push({ linha: linhaArq, coluna: "modelo", mensagem: "O modelo do carro está vazio." });
      return;
    }
    const anoDe = paraAno(campo(l, "ano_de"));
    const anoAte = paraAno(campo(l, "ano_ate"));
    if (anoDe === undefined) {
      erros.push({ linha: linhaArq, coluna: "ano_de", mensagem: "O ano inicial deve ter 4 dígitos (ex.: 2010)." });
      return;
    }
    if (anoAte === undefined) {
      erros.push({ linha: linhaArq, coluna: "ano_ate", mensagem: "O ano final deve ter 4 dígitos (ex.: 2016)." });
      return;
    }
    const preco = dinheiroParaCentavos(campo(l, "preco"));
    if (preco === null) {
      erros.push({ linha: linhaArq, coluna: "preco", mensagem: "O preço de venda está vazio ou inválido." });
      return;
    }
    const custo = dinheiroParaCentavos(campo(l, "custo")) ?? 0;
    const codigo = campo(l, "codigo");
    const motor = campo(l, "motor") || campo(l, "motor_versao");
    const estoque = paraInteiro(campo(l, "estoque")) ?? 0;
    const estoqueMinimo = paraInteiro(campo(l, "estoque_minimo")) ?? 0;

    const variante: VarianteImportada = {
      marca,
      modelo: modeloCarro,
      anoDe,
      anoAte,
      motorVersao: motor === "" ? null : motor,
      codigo: codigo === "" ? null : codigo,
      custoCentavos: custo,
      precoCentavos: preco,
      estoque,
      estoqueMinimo,
    };

    let item = grupos.get(nome);
    if (!item) {
      // O item "pai" herda os valores da primeira variante válida (usados quando
      // o controle por peça/ano está desligado).
      item = {
        nome,
        tipo: "produto",
        custoCentavos: custo,
        precoCentavos: preco,
        estoque,
        estoqueMinimo,
        variantes: [],
      };
      grupos.set(nome, item);
      ordem.push(nome);
    }
    item.variantes.push(variante);
  });

  const itens = ordem.map((n) => grupos.get(n)!).filter((it) => it.variantes.length > 0);
  return { modelo, itens, erros, totalLinhas: dados.length };
}
