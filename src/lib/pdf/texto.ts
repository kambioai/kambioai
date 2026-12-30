// Texto seguro pro PDF. As fontes embutidas só têm o alfabeto latino comum, e o
// @react-pdf QUEBRA o documento inteiro (erro "unitsPerEm") com qualquer caractere
// fora delas: emoji, "→", "✓" e até quebra de linha. Quem digita no celular usa
// tudo isso, então a limpeza passa por todos os campos, num lugar só.

/** O que Inter e Space Grotesk (os .woff de `fontes/`) sabem desenhar. */
const SEM_DESENHO =
  /[^\n\u0020-\u007e\u00a0-\u00ac\u00ae-\u00ff\u0152\u0153\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u2032\u2033\u2039\u203a\u20ac\u2122\u2191\u2193\u2212]/gu;

const TROCAS: Record<string, string> = {
  "→": "->",
  "←": "<-",
  "≥": ">=",
  "≤": "<=",
  "✓": "",
  "✔": "",
};

/** Troca ou tira o que a fonte não desenha. Mantém a quebra de linha. */
export function textoPdf(texto: string): string {
  return texto
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(
      SEM_DESENHO,
      (c) =>
        // Letra acentuada fora do português ("č") vira a letra base ("c").
        TROCAS[c] ?? c.normalize("NFKD").replace(SEM_DESENHO, ""),
    )
    .replace(/ {2,}/g, " ")
    .replace(/ +$/gm, "")
    .trim();
}

/** Só estes campos têm parágrafos; nos outros a quebra de linha vira espaço. */
const COM_PARAGRAFO = new Set(["relato", "observacoes"]);

/** Aplica `textoPdf` em todos os textos do documento, em qualquer nível. */
export function limparTextos<T>(valor: T, campo = ""): T {
  if (typeof valor === "string") {
    const limpo = textoPdf(valor);
    return (COM_PARAGRAFO.has(campo) ? limpo : limpo.replace(/\n+/g, " ")) as T;
  }
  if (Array.isArray(valor)) return valor.map((v) => limparTextos(v)) as T;
  if (valor && typeof valor === "object") {
    return Object.fromEntries(
      Object.entries(valor).map(([k, v]) => [k, limparTextos(v, k)]),
    ) as T;
  }
  return valor;
}
