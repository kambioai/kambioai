import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";

import { SeloStatus } from "@/components/admin/selo-status";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { buscarEmpresaAdmin } from "@/lib/dados/admin";
import type { EmpresaAdmin } from "@/lib/mock/admin";
import { rotuloSegmentoCom } from "@/lib/rotulos";
import {
  diasDeInadimplencia,
  nivelAcesso,
  type NivelAcesso,
} from "@/lib/stripe/acesso";

function diasLabel(dias: number): string {
  if (dias === 0) return "hoje";
  if (dias === 1) return "há 1 dia";
  return `há ${dias} dias`;
}

const fmtData = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "X funcionário(s) · Y gerente(s)" — assentos pagos da oficina. */
function rotuloEquipe({ funcionarios, gerentes }: EmpresaAdmin): string {
  const f = `${funcionarios} ${funcionarios === 1 ? "funcionário" : "funcionários"}`;
  const g = `${gerentes} ${gerentes === 1 ? "gerente" : "gerentes"}`;
  return `${f} · ${g}`;
}

const NIVEL_ACESSO_ROTULO: Record<NivelAcesso, string> = {
  completo: "acesso completo",
  bloqueado: "acesso bloqueado",
};

export default async function FichaEmpresa({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const empresa = await buscarEmpresaAdmin(id);

  return (
    <section className="space-y-5">
      <Link
        href="/admin/empresas"
        className="inline-flex items-center gap-1 text-legenda text-texto-secundario outline-none hover:text-principal focus-visible:text-principal"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar
      </Link>

      {!empresa ? (
        <EstadoVazio
          titulo="Empresa não encontrada"
          mensagem="Não achei nenhuma oficina com esse identificador."
          icone={Building2}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-grotesk text-titulo font-bold text-principal">
                {empresa.nome}
              </h1>
              <p className="text-corpo text-texto-secundario">
                {rotuloSegmentoCom(empresa.segmento, empresa.segmentoLivre)} ·{" "}
                {empresa.cidade}
              </p>
            </div>
            <SeloStatus status={empresa.status} />
          </div>

          <Cartao>
            <CartaoTitulo>Assinatura</CartaoTitulo>
            <dl className="mt-1 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Dado rotulo="Plano">Kambio {empresa.plano}</Dado>
              <Dado rotulo="Mensalidade">
                <ValorReais centavos={empresa.mrrCentavos} />
              </Dado>
              <Dado rotulo="Equipe">{rotuloEquipe(empresa)}</Dado>
              <Dado rotulo="Cliente desde">
                {fmtData.format(new Date(empresa.criadoEmISO))}
              </Dado>
              <Dado rotulo="Última OS registrada">
                {diasLabel(empresa.ultimoAcessoDias)}
              </Dado>
              <Dado rotulo="Custo de IA / mês">
                <ValorReais centavos={empresa.custoIaMesCentavos} />
              </Dado>
            </dl>
            <p className="mt-3 text-legenda text-texto-secundario">
              &quot;Última OS registrada&quot; é a última atividade da oficina —
              usamos como sinal de uso (não é hora de login).
            </p>
          </Cartao>

          {empresa.status === "inadimplente" ? (
            <Cartao>
              <CartaoTitulo>Cobrança</CartaoTitulo>
              {(() => {
                const dias = diasDeInadimplencia(empresa.inadimplenteDesde);
                const nivel = nivelAcesso(
                  empresa.status,
                  empresa.inadimplenteDesde,
                  undefined,
                  empresa.isento,
                );
                return (
                  <>
                    <p className="mt-1 text-corpo text-texto">
                      Em atraso {diasLabel(dias)} ·{" "}
                      <strong>{NIVEL_ACESSO_ROTULO[nivel]}</strong>
                    </p>
                    <p className="text-legenda text-texto-secundario">
                      Régua: 24h após a recusa do cartão → bloqueio. O Stripe
                      tenta recobrar por 7 dias; depois, a assinatura é
                      cancelada. Nenhum dado é apagado.
                    </p>
                  </>
                );
              })()}
            </Cartao>
          ) : null}

          <Cartao>
            <CartaoTitulo>Monitor da IA</CartaoTitulo>
            <p className="mt-1 text-corpo text-texto">
              Taxa de correção do cartão:{" "}
              <strong>{Math.round(empresa.taxaCorrecao * 100)}%</strong> das OS
            </p>
            <p className="text-legenda text-texto-secundario">
              Quanto menor, mais a IA está acertando as frases dessa oficina.
            </p>
          </Cartao>
        </>
      )}
    </section>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-legenda text-texto-secundario">{rotulo}</dt>
      <dd className="mt-0.5 font-medium text-texto">{children}</dd>
    </div>
  );
}
