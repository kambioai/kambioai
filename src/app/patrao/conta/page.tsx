import Link from "next/link";
import { FileText } from "lucide-react";

import {
  BotaoAssinar,
  BotaoPortal,
} from "@/components/assinatura/botoes-assinatura";
import { GerenciarPlano } from "@/components/assinatura/gerenciar-plano";
import { BotaoSair } from "@/components/auth/botao-sair";
import { DadosLgpd } from "@/components/conta/dados-lgpd";
import { EmpresaEditavel } from "@/components/conta/empresa-editavel";
import { Suporte } from "@/components/conta/suporte";
import { BotaoApp } from "@/components/pwa/botao-app";
import { AtivarPush } from "@/components/push/ativar-push";
import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { lerAssinatura, lerDadosConta } from "@/lib/dados";
import { lerConfigFiscal } from "@/lib/fiscal/dados";
import { membroAtual } from "@/lib/permissoes";
import type { StatusAssinatura } from "@/lib/stripe/acesso";

const ASSINATURA_ROTULO: Record<
  StatusAssinatura,
  { texto: string; classe: string }
> = {
  ativa: { texto: "Ativa", classe: "bg-confirmado/10 text-confirmado" },
  pendente: {
    texto: "Aguardando pagamento",
    classe: "bg-fundo text-texto-secundario",
  },
  inadimplente: {
    texto: "Em atraso",
    classe: "bg-atencao-fundo text-atencao",
  },
  bloqueada: { texto: "Bloqueada", classe: "bg-erro-fundo text-erro" },
  cancelada: { texto: "Cancelada", classe: "bg-fundo text-texto-secundario" },
};

export default async function Conta() {
  const [{ empresa }, assinatura, membro, fiscal] = await Promise.all([
    lerDadosConta(),
    lerAssinatura(),
    membroAtual(),
    lerConfigFiscal(),
  ]);
  const badge = ASSINATURA_ROTULO[assinatura.status];
  // Assinatura, exportação e exclusão são do DONO. O gerente vê a Conta (push,
  // empresa só-leitura, sair), mas não mexe em cobrança nem nos dados da oficina.
  const ehPatrao = membro?.papel === "patrao";

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Conta
        </h1>
        <BotaoApp />
      </div>

      {ehPatrao ? (
        <Cartao>
          <CartaoTitulo>Assinatura</CartaoTitulo>
          <div className="mt-1 flex items-center justify-between gap-3">
            <div>
              <p className="font-grotesk text-titulo font-bold text-principal">
                Kambio {assinatura.plano}
              </p>
              <p className="mt-1 text-corpo text-texto-secundario">
                <ValorReais
                  centavos={assinatura.valorCentavos}
                  className="text-texto"
                />
                /mês
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-legenda font-medium ${badge.classe}`}
            >
              {badge.texto}
            </span>
          </div>
          {assinatura.jaAssinou ? (
            <>
              <BotaoPortal className="mt-3" />
              <GerenciarPlano plano={assinatura.plano} />
            </>
          ) : (
            <BotaoAssinar className="mt-3">Assinar o Kambio</BotaoAssinar>
          )}
        </Cartao>
      ) : null}

      <AtivarPush />

      <EmpresaEditavel
        empresa={{
          nome: empresa.nome,
          cidade: empresa.cidade,
          segmento: empresa.segmento,
          segmentoLivre: empresa.segmentoLivre,
          telefone: empresa.telefone,
          cnpj: fiscal.cnpj,
          enderecoCep: fiscal.enderecoCep,
          enderecoLogradouro: fiscal.enderecoLogradouro,
          enderecoNumero: fiscal.enderecoNumero,
          enderecoBairro: fiscal.enderecoBairro,
          enderecoUf: fiscal.enderecoUf,
          garantiaDias: empresa.garantiaDias,
          garantiaTexto: empresa.garantiaTexto,
          orcamentoValidadeDias: empresa.orcamentoValidadeDias,
        }}
        editavel={ehPatrao}
      />

      <Cartao>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CartaoTitulo>Nota fiscal</CartaoTitulo>
            <p className="mt-1 flex items-center gap-2 text-corpo text-texto-secundario">
              <FileText className="h-4 w-4" aria-hidden="true" />
              {fiscal.ativo ? "Integração ligada" : "Integração desligada"}
            </p>
          </div>
          <Link href="/patrao/conta/nota-fiscal">
            <Button variant="secundario" size="sm">
              Configurar
            </Button>
          </Link>
        </div>
      </Cartao>

      {ehPatrao ? <DadosLgpd /> : null}

      <Suporte />

      <BotaoSair className="w-full" />
    </section>
  );
}

