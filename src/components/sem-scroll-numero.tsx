"use client";

import { useEffect } from "react";

/**
 * Impede que rolar o scroll sobre um input numérico FOCADO altere o valor
 * (comportamento padrão do `type="number"`). Junto com o CSS que esconde as
 * setinhas (globals.css), mata o spinner no app inteiro — inclusive em campos
 * futuros, sem precisar mexer em cada input. (Decisão do dono.)
 */
export function SemScrollNumero() {
  useEffect(() => {
    function aoRolar(e: WheelEvent) {
      const alvo = e.target;
      if (
        alvo instanceof HTMLInputElement &&
        alvo.type === "number" &&
        document.activeElement === alvo
      ) {
        // Desfoca: o número só muda com scroll quando está focado. Sem foco,
        // a página rola normalmente e o valor não é alterado.
        alvo.blur();
      }
    }
    document.addEventListener("wheel", aoRolar, { passive: true });
    return () => document.removeEventListener("wheel", aoRolar);
  }, []);

  return null;
}
