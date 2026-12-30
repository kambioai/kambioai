// Formatação de dados cadastrais para a tela e os PDFs. Funções PURAS: recebem o
// que está no banco (só dígitos) e, se não reconhecerem, devolvem como veio.

/** 17936189694 → (17) 93618-9694 */
export function formatarTelefone(valor: string): string {
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return valor;
}

/** 12345678000190 → 12.345.678/0001-90 */
export function formatarCnpj(valor: string): string {
  const d = valor.replace(/\D/g, "");
  if (d.length !== 14) return valor;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** CPF (11 dígitos) ou CNPJ (14) do cliente, já com o rótulo. */
export function formatarDocumento(valor: string): string {
  const d = valor.replace(/\D/g, "");
  if (d.length === 11) {
    return `CPF ${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  return d.length === 14 ? `CNPJ ${formatarCnpj(d)}` : valor;
}

/** 15010000 → 15010-000 */
export function formatarCep(valor: string): string {
  const d = valor.replace(/\D/g, "");
  return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : valor;
}

/** Número da OS com 4 casas: 42 → "0042". */
export function formatarNumeroOS(numero: number): string {
  return String(numero).padStart(4, "0");
}

/** "OS nº 0042" ou "Orçamento nº 0042". */
export function rotuloNumeroOS(numero: number, orcamento: boolean): string {
  return `${orcamento ? "Orçamento" : "OS"} nº ${formatarNumeroOS(numero)}`;
}
