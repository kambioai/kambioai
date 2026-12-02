"use client";

import { useEffect } from "react";

import { assinarPush, estadoPush } from "@/lib/push/cliente";

// PLAN-2 M7.2: avisos "ligados por padrão". Ao entrar no app, pede a permissão
// de notificação UMA vez por aparelho (guardado em localStorage). Se o usuário
// negar ou o navegador bloquear, não insiste — ele liga na tela Conta depois.
// Renderiza nada; só roda o efeito.
const CHAVE = "kambio_push_auto";

export function AutoAtivarPush() {
  useEffect(() => {
    let cancelado = false;
    (async () => {
      try {
        if (localStorage.getItem(CHAVE)) return; // já tentamos neste aparelho
      } catch {
        return; // sem localStorage: não arrisca ficar pedindo toda hora
      }
      const estado = await estadoPush();
      if (cancelado || estado !== "nao-inscrito") return;
      try {
        localStorage.setItem(CHAVE, "1");
      } catch {
        // segue mesmo sem conseguir marcar
      }
      try {
        await assinarPush();
      } catch {
        // permissão negada/indisponível — a tela Conta tem o botão manual
      }
    })();
    return () => {
      cancelado = true;
    };
  }, []);

  return null;
}
