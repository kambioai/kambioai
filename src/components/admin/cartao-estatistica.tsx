import type { ReactNode } from "react";

import { Cartao, CartaoTitulo } from "@/components/ui/cartao";

/**
 * Cartão de número do painel admin: um rótulo, um número grande e uma legenda.
 * `variante="lucro"` deixa o cartão marinho (usado no número principal).
 */
export function CartaoEstatistica({
  rotulo,
  valor,
  legenda,
  variante = "padrao",
}: {
  rotulo: string;
  valor: ReactNode;
  legenda?: string;
  variante?: "padrao" | "lucro";
}) {
  const corLegenda =
    variante === "lucro" ? "text-white/70" : "text-texto-secundario";
  return (
    <Cartao variante={variante}>
      <CartaoTitulo>{rotulo}</CartaoTitulo>
      {/* text-3xl (não text-painel) + break-words para o número caber no cartão
          no grid de 4 colunas; o [&>*] força o ValorReais filho a herdar este
          tamanho, senão ele reimpõe 40px e estoura o quadro. */}
      <p className="min-w-0 break-words font-grotesk text-3xl font-bold leading-tight [&>*]:!text-[length:inherit]">
        {valor}
      </p>
      {legenda ? (
        <p className={`mt-1 text-legenda ${corLegenda}`}>{legenda}</p>
      ) : null}
    </Cartao>
  );
}
