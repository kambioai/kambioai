import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import type { MetaMesView } from "@/lib/dados";

/**
 * Bloco "quanto falta pra pagar o mês / começar a lucrar" (PLAN-3 Fase 5 / #1).
 * Linguagem de dono de oficina (CLAUDE.md §10.5): "faltam R$ X", "é lucro".
 * Segue o filtro de mês do Painel (mostra o nome do mês quando não é o corrente).
 */
export function BlocoMeta({ meta }: { meta: MetaMesView }) {
  // "do mês" quando é o mês corrente; "de novembro" quando é outro mês.
  const sufixo = meta.ehMesCorrente ? "do mês" : `de ${meta.mesRotulo}`;

  // Sem contas cadastradas: não dá pra calcular o ponto de equilíbrio.
  if (meta.custosFixosCentavos === 0) {
    return (
      <Cartao>
        <CartaoTitulo>Meta do mês</CartaoTitulo>
        <p className="mt-1 text-corpo text-texto-secundario">
          Cadastre suas contas do mês (aluguel, luz, salários…) pra ver quanto
          falta pra começar a lucrar.
        </p>
        <Link
          href="/patrao/custos"
          className="mt-3 inline-block text-corpo font-medium text-principal hover:underline"
        >
          Cadastrar contas do mês
        </Link>
      </Cartao>
    );
  }

  // Contas pagas: daqui pra frente é lucro.
  if (meta.pago) {
    return (
      <Cartao className="border-confirmado/30 bg-confirmado/5">
        <div className="flex items-center gap-2 text-confirmado">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <CartaoTitulo className="mb-0 text-confirmado opacity-100">
            Contas {sufixo} pagas
          </CartaoTitulo>
        </div>
        <p className="mt-1 text-corpo text-texto-secundario">
          Daqui pra frente é lucro. {meta.ehMesCorrente ? "Este mês" : "Nesse mês"}{" "}
          você já está no lucro de:
        </p>
        <ValorReais
          centavos={meta.lucroLiquidoCentavos}
          tamanho="painel"
          className="text-confirmado"
        />
      </Cartao>
    );
  }

  // Ainda falta pagar as contas do mês.
  const pct = Math.round(meta.progresso * 100);
  return (
    <Cartao>
      <CartaoTitulo>Pra pagar as contas {sufixo} faltam</CartaoTitulo>
      <ValorReais
        centavos={meta.faltaCentavos}
        tamanho="painel"
        className="text-principal"
      />
      <p className="mt-1 text-corpo text-texto-secundario">
        Depois disso, tudo que entrar é lucro.
      </p>
      <div
        className="mt-3 h-2 w-full overflow-hidden rounded-full bg-fundo"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Quanto das contas do mês já foi coberto"
      >
        <div
          className="h-full rounded-full bg-destaque"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-2 text-legenda text-texto-secundario">
        Já fez{" "}
        <ValorReais centavos={meta.lucroMesCentavos} className="text-texto" /> de{" "}
        <ValorReais
          centavos={meta.custosFixosCentavos}
          className="text-texto"
        />{" "}
        em contas.
      </p>
    </Cartao>
  );
}
