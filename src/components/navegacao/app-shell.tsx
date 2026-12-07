import type { ReactNode } from "react";

import { AutoAtivarPush } from "@/components/push/auto-ativar-push";
import { NavegacaoPerfil } from "./navegacao-perfil";
import { TopoApp } from "./topo-app";
import type { PerfilApp } from "./perfis";

/**
 * Moldura do app para um perfil: barra lateral/rodapé + topo + conteúdo.
 * O conteúdo fica centralizado e com respiro no rodapé no celular para não
 * ficar embaixo da barra fixa.
 */
export function AppShell({
  perfil,
  children,
  rotulo,
}: {
  perfil: PerfilApp;
  children: ReactNode;
  // Rótulo do menu (ex.: "Gerente" sobre o perfil "patrao" — PLAN-5 Fase 6).
  rotulo?: string;
}) {
  // O admin é pensado para o computador, então o conteúdo pode ser mais largo.
  const largura = perfil === "admin" ? "max-w-5xl" : "max-w-3xl";
  return (
    <div className="min-h-dvh">
      {/* M7.2: liga os avisos no celular por padrão (patrão e funcionário). */}
      {perfil !== "admin" ? <AutoAtivarPush /> : null}
      <NavegacaoPerfil perfil={perfil} rotulo={rotulo} />
      <div className="md:pl-60">
        <TopoApp perfil={perfil} />
        <main
          className={`mx-auto w-full px-4 pb-28 pt-5 md:pb-10 ${largura}`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
