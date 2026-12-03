"use client";

import { Check, Circle } from "lucide-react";

import { requisitosSenha } from "@/lib/validacao/senha";

/**
 * Checklist de senha forte abaixo do campo (PLAN-3 Fase 2 / M2): cada requisito
 * acende em verde quando cumprido e fica cinza enquanto falta, em tempo real.
 */
export function RequisitosSenha({ senha }: { senha: string }) {
  const reqs = requisitosSenha(senha);
  return (
    <ul className="space-y-1" aria-live="polite">
      {reqs.map((r) => (
        <li
          key={r.id}
          className={`flex items-center gap-2 text-legenda ${
            r.ok ? "text-confirmado" : "text-texto-secundario"
          }`}
        >
          {r.ok ? (
            <Check className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <Circle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          {r.rotulo}
        </li>
      ))}
    </ul>
  );
}
