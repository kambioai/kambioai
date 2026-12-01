import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Registra os tokens de fonte da Identidade visual (tailwind.config.ts) como
// "font-size" no tailwind-merge. Sem isso, o merge trata text-legenda/text-corpo/
// text-titulo/text-painel como COR de texto e descarta um text-white anterior
// (ex.: <Button size="sm"> fica com texto escuro). Agora tamanho e cor convivem.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["legenda", "corpo", "titulo", "painel"] }],
    },
  },
});

/** Junta classes do Tailwind com precedência correta (padrão shadcn/ui). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Formata centavos (inteiros) como moeda brasileira: 123456 -> "R$ 1.234,56". */
export function formatarReais(centavos: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(centavos / 100);
}
