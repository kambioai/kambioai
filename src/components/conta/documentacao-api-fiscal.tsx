"use client";

import { useState } from "react";
import { Check, ChevronDown, Code2, Copy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";

// PLAN-9 Fase 6 — Documentação da API fiscal DENTRO de Integrações (logada).
// Decisão 7 do PLAN-9: documentação na tela por ora; pública depois. Dobrável
// (fica recolhida) pra não poluir a tela de config — um nível só (UX §1).
//
// Fonte da verdade dos valores abaixo (mantidos em sincronia à mão, pois este é
// um componente CLIENT e não pode importar os módulos server/node):
//   - header da assinatura: CABECALHO_ASSINATURA = "x-kambio-assinatura"
//     (src/lib/fiscal/assinatura.ts)
//   - versão do pacote: FORMATO_FISCAL_VERSAO = "1.0" (src/lib/fiscal/payload.ts)
const HEADER_ASSINATURA = "x-kambio-assinatura";
const VERSAO_PACOTE = "1.0";

export function DocumentacaoApiFiscal({ baseUrl }: { baseUrl: string }) {
  const [aberto, setAberto] = useState(false);
  const base = baseUrl.replace(/\/+$/, "");

  const curlPendentes = `curl -H "Authorization: Bearer SUA_API_KEY" \\
  ${base}/api/fiscal/v1/pendentes`;

  const curlOs = `curl -H "Authorization: Bearer SUA_API_KEY" \\
  ${base}/api/fiscal/v1/os/OS_ID`;

  const curlRetorno = `curl -X POST ${base}/api/fiscal/v1/os/OS_ID/retorno \\
  -H "Authorization: Bearer SUA_API_KEY" \\
  -H "content-type: application/json" \\
  -d '{
    "status": "confirmado",
    "numeroNota": "123",
    "serie": "1",
    "chaveAcesso": "3525...",
    "linkPdf": "https://seu-sistema.com/nota/123.pdf",
    "linkXml": "https://seu-sistema.com/nota/123.xml",
    "mensagem": "Emitida"
  }'`;

  const exemploWebhook = `{
  "evento": "emissao",
  "enviadoEm": "2026-12-21T12:00:00.000Z",
  "dados": {
    "versao": "${VERSAO_PACOTE}",
    "emitente": {
      "nome": "Oficina do Zé",
      "cnpj": "00000000000000",
      "inscricaoEstadual": null,
      "inscricaoMunicipal": null,
      "regimeTributario": "simples",
      "endereco": { "cep": "15000000", "logradouro": "Rua A",
        "numero": "10", "bairro": "Centro", "municipio": "Rio Preto", "uf": "SP" }
    },
    "referencia": {
      "osId": "uuid-da-os",
      "placa": "ABC1D23",
      "veiculo": "VW Gol · 2015 · 45.000 km",
      "dataIso": "2026-12-21T12:00:00.000Z"
    },
    "destinatario": { "nome": "João", "telefone": null },
    "pagamento": { "forma": "credito", "parcelas": 2 },
    "itens": [
      { "descricao": "Pastilha de freio", "tipo": "produto", "quantidade": 1,
        "valorUnitarioCentavos": 15000, "valorTotalCentavos": 15000, "codigo": "PF-123" },
      { "descricao": "Alinhamento", "tipo": "servico", "quantidade": 1,
        "valorUnitarioCentavos": 8000, "valorTotalCentavos": 8000, "codigo": null }
    ],
    "totais": { "produtosCentavos": 15000, "servicosCentavos": 8000, "totalCentavos": 23000 }
  }
}`;

  const validarHmac = `const corpoCru = await req.text(); // o corpo exato, sem reserializar
const assinatura = req.headers["${HEADER_ASSINATURA}"];
const esperado = crypto
  .createHmac("sha256", SEU_SEGREDO_DO_WEBHOOK)
  .update(corpoCru, "utf8")
  .digest("hex");
// confira assinatura === esperado antes de confiar no dado`;

  return (
    <Cartao>
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex w-full items-center justify-between gap-2 text-left outline-none"
      >
        <CartaoTitulo>
          <span className="inline-flex items-center gap-2">
            <Code2 className="h-4 w-4 text-texto-secundario" aria-hidden="true" />
            Documentação da API
          </span>
        </CartaoTitulo>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-texto-secundario transition-transform ${
            aberto ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {aberto ? (
        <div className="mt-3 space-y-6">
          <p className="text-corpo text-texto-secundario">
            O Kambio entrega os dados da OS entregue (só valores de venda) de dois
            jeitos — use o que seu sistema preferir:
          </p>

          <Secao titulo="1. Webhook (push) — o Kambio chama seu sistema">
            <p className="text-legenda text-texto-secundario">
              Ao clicar em <strong>Enviar para nota fiscal</strong> (e ao cancelar
              uma OS já enviada), fazemos um <code>POST</code> na sua URL com este
              corpo. O campo <code>evento</code> vale{" "}
              <code>emissao</code> ou <code>cancelamento</code>.
            </p>
            <Codigo texto={exemploWebhook} />
            <p className="text-legenda text-texto-secundario">
              Cada envio vai <strong>assinado</strong>: o header{" "}
              <code>{HEADER_ASSINATURA}</code> traz o HMAC-SHA256 do corpo cru com o
              seu <strong>segredo do webhook</strong>, em hexadecimal. Confira antes
              de confiar:
            </p>
            <Codigo texto={validarHmac} />
          </Secao>

          <Secao titulo="2. API (pull) — seu sistema busca no Kambio">
            <p className="text-legenda text-texto-secundario">
              Autentique com a <strong>API key</strong> no header{" "}
              <code>Authorization: Bearer SUA_API_KEY</code> (ou{" "}
              <code>x-api-key</code>). Cada chave só enxerga a própria oficina.
            </p>
            <Endpoint metodo="GET" caminho="/api/fiscal/v1/pendentes">
              A fila de OS esperando emissão (eventos ainda pendentes).
            </Endpoint>
            <Codigo texto={curlPendentes} />
            <Endpoint metodo="GET" caminho="/api/fiscal/v1/os/:id">
              O pacote de uma OS (o mesmo formato do webhook, em{" "}
              <code>pacote</code>).
            </Endpoint>
            <Codigo texto={curlOs} />
            <Endpoint metodo="POST" caminho="/api/fiscal/v1/os/:id/retorno">
              Devolve o resultado da emissão. <code>status</code> ={" "}
              <code>confirmado</code>, <code>erro</code> ou <code>cancelado</code>;
              os demais campos são opcionais. Aí a nota aparece na OS.
            </Endpoint>
            <Codigo texto={curlRetorno} />
          </Secao>

          <Secao titulo="3. Observações">
            <ul className="list-disc space-y-1 pl-5 text-legenda text-texto-secundario">
              <li>
                Valores em <strong>centavos</strong> (inteiros): divida por 100 pra
                ter reais.
              </li>
              <li>
                Itens vêm separados por <code>tipo</code>:{" "}
                <code>produto</code> (NF-e/NFC-e) e <code>servico</code> (NFS-e).
              </li>
              <li>
                O pacote <strong>nunca</strong> traz custo, taxa ou lucro — só
                valores de venda.
              </li>
              <li>
                Versão do formato do pacote: <code>{VERSAO_PACOTE}</code> (o campo{" "}
                <code>versao</code>).
              </li>
            </ul>
          </Secao>
        </div>
      ) : null}
    </Cartao>
  );
}

function Secao({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <h3 className="font-grotesk text-corpo font-bold text-principal">
        {titulo}
      </h3>
      {children}
    </div>
  );
}

function Endpoint({
  metodo,
  caminho,
  children,
}: {
  metodo: "GET" | "POST";
  caminho: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-linha bg-fundo px-3 py-2">
      <p className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-principal px-2 py-0.5 font-mono text-legenda font-bold text-white">
          {metodo}
        </span>
        <code className="min-w-0 break-all font-mono text-legenda text-texto">
          {caminho}
        </code>
      </p>
      <p className="mt-1 text-legenda text-texto-secundario">{children}</p>
    </div>
  );
}

/** Bloco de código com botão de copiar (rola na horizontal em 360px). */
function Codigo({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-xl border border-linha bg-texto px-3 py-3 text-legenda text-white">
        <code className="font-mono whitespace-pre">{texto}</code>
      </pre>
      <Button
        variant="secundario"
        size="sm"
        aria-label="Copiar o exemplo"
        className="absolute right-2 top-2"
        onClick={async () => {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1500);
        }}
      >
        {copiado ? (
          <Check className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Copy className="h-4 w-4" aria-hidden="true" />
        )}
      </Button>
    </div>
  );
}
