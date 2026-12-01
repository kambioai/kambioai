import Link from "next/link";
import { User } from "lucide-react";

import { Logo } from "@/components/logo";
import { SinoComunicados } from "./sino-comunicados";
import { listarAvisos } from "@/lib/dados";
import { configPerfis, type PerfilApp } from "./perfis";

/**
 * Barra do topo do app. No celular mostra o logo (a lateral fica escondida);
 * no computador o logo vive na barra lateral. À direita, na ordem:
 * Fechamento (só patrão — M2.6), o sino de avisos (M2.4) e o ícone de conta.
 */
export async function TopoApp({ perfil }: { perfil: PerfilApp }) {
  const cfg = configPerfis[perfil];
  const avisos = cfg.sino ? await listarAvisos() : [];
  const IconeFechamento = cfg.fechamento?.icone;

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-linha bg-superficie/95 px-4 backdrop-blur">
      <Link
        href={cfg.inicio}
        className="md:hidden"
        aria-label={`Início — ${cfg.nome}`}
      >
        <Logo tamanho={30} comNome />
      </Link>
      <div className="hidden md:block" />

      <div className="flex items-center gap-2">
        {cfg.fechamento && IconeFechamento ? (
          <Link
            href={cfg.fechamento.href}
            className="flex h-10 items-center gap-2 rounded-full border border-linha px-3 text-legenda font-medium text-texto-secundario outline-none transition-colors hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            <IconeFechamento
              className="h-5 w-5"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{cfg.fechamento.rotulo}</span>
          </Link>
        ) : null}

        {cfg.sino ? <SinoComunicados avisos={avisos} /> : null}

        {cfg.conta ? (
          <Link
            href={cfg.conta.href}
            aria-label="Conta"
            className="grid h-10 w-10 place-items-center rounded-full border border-linha text-texto-secundario outline-none transition-colors hover:text-principal focus-visible:ring-2 focus-visible:ring-principal"
          >
            <User className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </header>
  );
}
