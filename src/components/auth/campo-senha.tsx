"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Campo de senha com botão de "olho" para mostrar/ocultar (PLAN-3 Fase 2).
 * Espelha o CampoTexto (rótulo + erro + forwardRef p/ o React Hook Form), mas
 * controla o `type` internamente — não passe `type` ao usá-lo.
 */
export interface CampoSenhaProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  erro?: string;
}

export const CampoSenha = React.forwardRef<HTMLInputElement, CampoSenhaProps>(
  ({ label, erro, id, className, ...props }, ref) => {
    const [mostrar, setMostrar] = React.useState(false);
    const campoId = id ?? props.name;
    const erroId = erro ? `${campoId}-erro` : undefined;
    return (
      <div className="space-y-1.5">
        <label
          htmlFor={campoId}
          className="block text-legenda font-medium text-texto"
        >
          {label}
        </label>
        <div className="relative">
          <input
            id={campoId}
            ref={ref}
            type={mostrar ? "text" : "password"}
            aria-invalid={erro ? true : undefined}
            aria-describedby={erroId}
            className={cn(
              "h-[52px] w-full rounded-xl border bg-superficie pl-3 pr-14 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal",
              erro ? "border-erro" : "border-linha",
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setMostrar((v) => !v)}
            aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={mostrar}
            className="absolute right-1 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-lg text-texto-secundario outline-none hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            {mostrar ? (
              <EyeOff className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Eye className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
        {erro ? (
          <p id={erroId} className="text-legenda text-erro">
            {erro}
          </p>
        ) : null}
      </div>
    );
  },
);
CampoSenha.displayName = "CampoSenha";
