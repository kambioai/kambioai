// PLAN-10 — Emissão da NFC-e pelo conector nativo da Bling (server).
//
// A nota de BALCÃO/CONSUMIDOR (modelo 65). Usa o access token (renovado se
// preciso) pra: criar a NFC-e na Bling, enviá-la (emitir) e ler o retorno
// (número/série/chave/links). Grava tudo em fiscal_eventos — a MESMA tabela da
// PLAN-9, então o card da OS já mostra. O Kambio NÃO emite: quem emite é a
// Bling, na conta da oficina. Trocamos NF-e→NFC-e porque a NFC-e dispensa
// endereço do destinatário ("CPF na nota"), que travava a NF-e.
//
// ⚠️ Os endpoints/corpo da API v3 da Bling ficam centralizados em constantes.ts
// (BLING_NFCE) — a confirmar contra a 1ª resposta real. O fluxo é defensivo
// (nunca lança; grava a resposta crua em ultima_resposta) pra, no teste real,
// lermos o que a Bling devolve e ajustarmos. Em erro, o evento fica 'erro'.

import "server-only";

import {
  BLING_API_BASE,
  BLING_NFCE,
} from "@/lib/fiscal/bling/constantes";
import { mapearNfceBling } from "@/lib/fiscal/bling/mapear";
import { tokenBlingValido } from "@/lib/fiscal/bling/oauth";
import type { ResultadoEnvio } from "@/lib/fiscal/envio";
import type { PayloadFiscal } from "@/lib/fiscal/payload";
import { criarClienteServico } from "@/lib/supabase/service";
import type { Json } from "@/types/supabase";

interface RespostaBling {
  ok: boolean;
  status: number;
  corpo: unknown;
}

/** Chamada genérica à API da Bling (Bearer). Nunca lança. */
async function chamar(
  token: string,
  metodo: "GET" | "POST",
  caminho: string,
  corpo?: unknown,
): Promise<RespostaBling> {
  try {
    const res = await fetch(`${BLING_API_BASE}${caminho}`, {
      method: metodo,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        ...(corpo ? { "content-type": "application/json" } : {}),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    let parsed: unknown = null;
    try {
      parsed = await res.json();
    } catch {
      parsed = null;
    }
    return { ok: res.ok, status: res.status, corpo: parsed };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      corpo: { erro: e instanceof Error ? e.message : "falha de rede" },
    };
  }
}

/** Tenta extrair o id da NF-e criada da resposta da Bling (formato { data: { id } }). */
function idDaNota(corpo: unknown): string | null {
  const data = (corpo as { data?: { id?: unknown } } | null)?.data;
  const id = data?.id;
  return typeof id === "number" || typeof id === "string" ? String(id) : null;
}

/** Lê número/série/chave/links do retorno da Bling (campos variam — best-effort). */
function dadosDaNota(corpo: unknown): {
  numero: string | null;
  serie: string | null;
  chave: string | null;
  pdf: string | null;
  xml: string | null;
} {
  const d = (corpo as { data?: Record<string, unknown> } | null)?.data ?? {};
  const txt = (v: unknown): string | null =>
    typeof v === "string" && v.length > 0
      ? v
      : typeof v === "number"
        ? String(v)
        : null;
  const links = (d.linkPDF || d.linkDanfe || d.pdf) as unknown;
  return {
    numero: txt(d.numero),
    serie: txt(d.serie),
    chave: txt(d.chaveAcesso),
    pdf: txt(links),
    xml: txt(d.linkXML || d.xml),
  };
}

/**
 * Emite a NF-e da OS pela Bling e grava o evento. Reaproveita o pacote já
 * montado (só venda) — o mapeador nunca vê custo/lucro.
 */
export async function despacharBling(
  empresaId: string,
  osId: string,
  payload: PayloadFiscal,
): Promise<ResultadoEnvio> {
  const sb = criarClienteServico();

  const gravarErro = async (msg: string): Promise<ResultadoEnvio> => {
    await sb.from("fiscal_eventos").insert({
      empresa_id: empresaId,
      os_id: osId,
      tipo: "emissao",
      status: "erro",
      payload: payload as unknown as Json,
      tentativas: 1,
      ultima_resposta: msg.slice(0, 2000),
    });
    return { ok: false, erro: msg };
  };

  // Trava anti-duplicata: se a OS já tem nota confirmada, não cria outra. Evita
  // o "já existe nota com este XML" quando o usuário clica duas vezes (o card já
  // esconde o botão nesse estado — isto é defesa em profundidade).
  const { data: jaEmitida } = await sb
    .from("fiscal_eventos")
    .select("numero_nota")
    .eq("os_id", osId)
    .eq("tipo", "emissao")
    .eq("status", "confirmado")
    .limit(1)
    .maybeSingle();
  if (jaEmitida) {
    return { ok: false, erro: "Esta OS já tem nota fiscal emitida." };
  }

  const token = await tokenBlingValido(empresaId);
  if (!token) {
    return gravarErro("Bling desconectada. Reconecte em Conta → Nota fiscal.");
  }

  // Sem item de produto não há NFC-e de peça (serviço é NFS-e, outra fase).
  const corpoNfce = mapearNfceBling(payload);
  if (corpoNfce.itens.length === 0) {
    return gravarErro(
      "Esta OS não tem peça (produto) para emitir NFC-e. (Serviço será NFS-e, em breve.)",
    );
  }

  // 1) cria a NFC-e
  const criada = await chamar(token, "POST", BLING_NFCE, corpoNfce);
  if (!criada.ok) {
    const cru = JSON.stringify(criada.corpo);
    // A Bling recusa conteúdo idêntico ao de uma nota já lançada. Mensagem clara
    // (não é "faltou dado": a nota já existe — mude a OS se precisa de outra).
    if (/j[áa]\s+existe|este\s+xml/i.test(cru)) {
      return gravarErro(
        "Essa nota já foi lançada na Bling (conteúdo idêntico a uma existente). Se precisa de uma nova, altere a OS (ex.: quantidade).",
      );
    }
    return gravarErro(
      `A Bling recusou a criação da nota (HTTP ${criada.status}). ${cru}`,
    );
  }
  const notaId = idDaNota(criada.corpo);
  if (!notaId) {
    return gravarErro(
      `A Bling criou a nota mas não devolveu o id. ${JSON.stringify(criada.corpo)}`,
    );
  }

  // 2) envia (emite) a NFC-e
  const enviada = await chamar(token, "POST", `${BLING_NFCE}/${notaId}/enviar`);
  if (!enviada.ok) {
    return gravarErro(
      `A Bling recusou o envio da nota (HTTP ${enviada.status}). ${JSON.stringify(
        enviada.corpo,
      )}`,
    );
  }

  // 3) lê os dados da nota (número/chave/links) — do envio ou relendo a nota
  let dados = dadosDaNota(enviada.corpo);
  if (!dados.numero && !dados.chave) {
    const relida = await chamar(token, "GET", `${BLING_NFCE}/${notaId}`);
    if (relida.ok) dados = dadosDaNota(relida.corpo);
  }

  // 4) grava o evento confirmado — o card da OS passa a mostrar a nota
  await sb.from("fiscal_eventos").insert({
    empresa_id: empresaId,
    os_id: osId,
    tipo: "emissao",
    status: "confirmado",
    payload: payload as unknown as Json,
    tentativas: 1,
    ultima_resposta: `Bling nota ${notaId}`,
    numero_nota: dados.numero,
    serie: dados.serie,
    chave_acesso: dados.chave,
    link_pdf: dados.pdf,
    link_xml: dados.xml,
  });

  return { ok: true, status: "enviado" };
}
