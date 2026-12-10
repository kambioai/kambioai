import Link from "next/link";
import { AlertTriangle } from "lucide-react";

/**
 * Faixa de aviso de cobrança no topo da área logada (janela de 24h antes do
 * bloqueio — PLAN-7 Fase 4). Laranja (atenção), nunca vermelho de marca. O link
 * "Atualizar pagamento" só aparece pra quem pode resolver (patrão); o
 * funcionário vê só o aviso.
 */
export function AvisoCobranca({
  texto,
  podeResolver = false,
}: {
  texto: string;
  podeResolver?: boolean;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl bg-atencao-fundo px-4 py-3">
      <AlertTriangle
        className="mt-0.5 h-5 w-5 shrink-0 text-atencao"
        aria-hidden="true"
      />
      <div className="space-y-1">
        <p className="text-corpo font-medium text-atencao">{texto}</p>
        {podeResolver ? (
          <Link
            href="/patrao/conta"
            className="inline-block text-legenda font-medium text-atencao underline"
          >
            Atualizar pagamento
          </Link>
        ) : null}
      </div>
    </div>
  );
}
