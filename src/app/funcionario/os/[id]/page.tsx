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
  buscarIntentOrdemFuncionario,
  buscarOrdemFuncionario,
  listarCatalogoFuncionario,
  listarVariantesPorItemFuncionario,
} from "@/lib/dados";
import { lerConfigFiscal, lerEventoFiscalOS } from "@/lib/fiscal/dados";
import { rotuloNumeroOS } from "@/lib/formato";
import { lerCpfClienteOS } from "@/server/fiscal";
import { classeStatus, rotuloStatus } from "@/lib/rotulos";
import { cn } from "@/lib/utils";

// Detalhe da OS do funcionário (PLAN-3 Fase 4): SEM custo/taxa/lucro — só venda.
// Pode editar, mas só o que ELE registrou (o servidor e o banco também barram).
export default async function OrdemDetalheFuncionario({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [os, editavel, catalogo, variantesPorItem, fiscal, eventoFiscal, cli] =
    await Promise.all([
      buscarOrdemFuncionario(id),
      buscarIntentOrdemFuncionario(id),
      listarCatalogoFuncionario(),
      listarVariantesPorItemFuncionario(),
      lerConfigFiscal(),
      lerEventoFiscalOS(id),
      lerCpfClienteOS(id),
    ]);

  return (
    <section className="space-y-5">
      <Link
        href="/funcionario/patio"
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
              {os.autor ? (
                <p className="text-legenda text-texto-secundario">
                  Registrado por {os.autor}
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
            <div className="mt-3 flex items-center justify-between border-t border-linha pt-3">
              <span className="text-corpo font-medium text-texto">Total</span>
              <ValorReais
                centavos={os.totalCentavos}
                tamanho="titulo"
                className="text-principal"
              />
            </div>
          </Cartao>

          <AnotacoesOS
            osId={os.id}
            relato={os.relato ?? null}
            observacoes={os.observacoes ?? null}
            editavel={os.ehMinha}
          />

          {os.ehMinha && editavel ? (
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
          ) : (
            <p className="rounded-xl bg-fundo px-3 py-2 text-legenda text-texto-secundario">
              Só quem registrou pode editar esta OS.
            </p>
          )}

          {/* Mudar status / entregar (PLAN-4 Fase 2d): mesmas ações do patrão —
              o funcionário muda status e recebe o pagamento, sem ver custo/lucro. */}
          <AcoesOS osId={os.id} status={os.status} />

          {/* Recibo de entrega (PLAN-4 Fase 4): só com a OS entregue/paga. */}
          {os.status === "entregue" ? (
            <BotaoReciboOS osId={os.id} />
          ) : null}

          {/* Nota fiscal (PLAN-9 Fase 4): o funcionário também envia (só venda). */}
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
