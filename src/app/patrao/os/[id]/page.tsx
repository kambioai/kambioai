import Link from "next/link";
import { ArrowLeft, FileX } from "lucide-react";

import { AcoesOS } from "@/components/os/acoes-os";
import { AnotacoesOS } from "@/components/os/anotacoes-os";
import { BotaoEditarOS } from "@/components/os/botao-editar-os";
import { BotaoNotaFiscal } from "@/components/os/botao-nota-fiscal";
import { BotaoReciboOS } from "@/components/os/botao-recibo-os";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { EstadoVazio } from "@/components/estado-vazio/estado-vazio";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import {
  buscarIntentOrdem,
  buscarOrdem,
  listarCatalogo,
  listarVariantesPorItemFuncionario,
} from "@/lib/dados";
import { lerConfigFiscal, lerEventoFiscalOS } from "@/lib/fiscal/dados";
import { rotuloNumeroOS } from "@/lib/formato";
import { lerCpfClienteOS } from "@/server/fiscal";
import { classeStatus, rotuloPagamento, rotuloStatus } from "@/lib/rotulos";
import { cn } from "@/lib/utils";

export default async function OrdemDetalhe({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [os, editavel, catalogo, variantesPorItem, fiscal, eventoFiscal, cli] =
    await Promise.all([
      buscarOrdem(id),
      buscarIntentOrdem(id),
      listarCatalogo(),
      listarVariantesPorItemFuncionario(),
      lerConfigFiscal(),
      lerEventoFiscalOS(id),
      lerCpfClienteOS(id),
    ]);

  return (
    <section className="space-y-5">
      <Link
        href="/patrao/patio"
        className="inline-flex items-center gap-1 text-legenda text-texto-secundario outline-none hover:text-principal focus-visible:text-principal"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Voltar
      </Link>

      {!os ? (
        <EstadoVazio
          titulo="OS não encontrada"
          mensagem="Essa ordem de serviço não existe ou foi removida."
          icone={FileX}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-grotesk text-titulo font-bold text-principal">
                {os.placa === "—" ? "Venda de balcão" : os.placa}
              </h1>
              {os.numero != null ? (
                <p className="text-legenda font-medium text-texto">
                  {rotuloNumeroOS(os.numero, os.status === "orcamento")}
                </p>
              ) : null}
              <p className="text-corpo text-texto-secundario">
                {os.modelo || "Sem veículo"}
                {os.km != null ? ` · ${os.km.toLocaleString("pt-BR")} km` : ""}
              </p>
              {os.entregueEmRotulo ? (
                <p className="text-legenda text-texto-secundario">
                  Entregue em {os.entregueEmRotulo}
                </p>
              ) : null}
            </div>
            <span
              className={cn(
                "rounded-full px-3 py-1 text-legenda font-medium",
                classeStatus[os.status],
              )}
            >
              {rotuloStatus[os.status]}
            </span>
          </div>

          <Cartao>
            <CartaoTitulo>Itens</CartaoTitulo>
            <ul className="mt-1 divide-y divide-linha">
              {os.itens.map((it, i) => (
                <li
                  key={`${it.nome}-${i}`}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <span className="text-corpo text-texto">
                      {it.quantidade > 1 ? `${it.quantidade}× ` : ""}
                      {it.nome}
                    </span>
                    {it.aplicacaoRotulo ? (
                      <span className="block text-legenda text-texto-secundario">
                        {it.aplicacaoRotulo}
                        {it.codigo ? ` · cód. ${it.codigo}` : ""}
                      </span>
                    ) : null}
                  </div>
                  <ValorReais
                    centavos={it.precoCentavos * it.quantidade}
                    className="shrink-0 text-texto"
                  />
                </li>
              ))}
            </ul>
          </Cartao>

          <Cartao variante="lucro">
            <div className="flex items-center justify-between gap-3">
              <span className="text-corpo text-white/80">Total</span>
              <ValorReais
                centavos={os.totalCentavos}
                tamanho="titulo"
                className="text-white"
              />
            </div>
            <dl className="mt-3 space-y-1 text-corpo text-white/80">
              <Linha rotulo="Custo">
                <ValorReais centavos={os.custoCentavos} className="text-white" />
              </Linha>
              <Linha rotulo="Taxa">
                <ValorReais centavos={os.taxaCentavos} className="text-white" />
              </Linha>
              {os.formaPagamento ? (
                <Linha rotulo="Pagamento">
                  <span className="text-white">
                    {rotuloPagamento[os.formaPagamento]}
                  </span>
                </Linha>
              ) : null}
              <Linha rotulo="Lucro">
                <ValorReais
                  centavos={
                    os.totalCentavos - os.custoCentavos - os.taxaCentavos
                  }
                  tamanho="titulo"
                  className="text-white"
                />
              </Linha>
            </dl>
          </Cartao>

          <AnotacoesOS
            osId={os.id}
            relato={os.relato ?? null}
            observacoes={os.observacoes ?? null}
            editavel
          />

          {editavel ? (
            <BotaoEditarOS
              osId={os.id}
              intent={editavel.intent}
              rotulos={editavel.rotulos}
              catalogo={catalogo.map((c) => ({
                id: c.id,
                nome: c.nome,
                tipo: c.tipo,
              }))}
              variantesPorItem={variantesPorItem}
            />
          ) : null}

          <AcoesOS osId={os.id} status={os.status} />

          {/* Recibo de entrega (PLAN-4 Fase 4): só com a OS entregue/paga. */}
          {os.status === "entregue" ? (
            <BotaoReciboOS osId={os.id} />
          ) : null}

          {/* Nota fiscal (PLAN-9 Fase 4): só com a OS entregue e integração ligada. */}
          {os.status === "entregue" && fiscal.ativo ? (
            <BotaoNotaFiscal
              osId={os.id}
              ultimo={eventoFiscal}
              temCliente={cli.temCliente}
              cpfCliente={cli.cpf}
            />
          ) : null}
        </>
      )}
    </section>
  );
}

function Linha({
  rotulo,
  children,
}: {
  rotulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt>{rotulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}
