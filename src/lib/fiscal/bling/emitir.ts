// PLAN-10 — Emissão da NFC-e pelo conector nativo da Bling (server).
//
// A nota de BALCÃO/CONSUMIDOR (modelo 65). Usa o access token (renovado se
// preciso) pra: criar a NFC-e na Bling, enviá-la (emitir) e ler o retorno
// (número/série/chave/links). Grava tudo em fiscal_eventos — a MESMA tabela da
// PLAN-9, então o card da OS já mostra. O Kambio NÃO emite: quem emite é a
// Bling, na conta da oficina. Trocamos NF-e→NFC-e porque a NFC-e dispensa
// endereço do destinatário ("CPF na nota"), que travava a NF-e.
//
// O id da nota na Bling fica em `payload.bling.notaId` do evento: tentar de novo
// CONTINUA a mesma nota em vez de criar outra. O fluxo nunca lança; em erro, grava
// a resposta crua em ultima_resposta e o evento fica 'erro'.

import "server-only";

import {
  BLING_API_BASE,
  BLING_NFCE,
} from "@/lib/fiscal/bling/constantes";
import { mapearNfceBling, tiposPagamentoBling } from "@/lib/fiscal/bling/mapear";
import { tokenBlingValido } from "@/lib/fiscal/bling/oauth";
import { destinoDaNota } from "@/lib/fiscal/bling/situacao";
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
  metodo: "GET" | "POST" | "PUT",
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

/** Tenta extrair o id da nota criada da resposta da Bling (formato { data: { id } }). */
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

function situacaoDaNota(corpo: unknown): number | null {
  const s = (corpo as { data?: { situacao?: unknown } } | null)?.data?.situacao;
  return typeof s === "number" ? s : null;
}

/** Id da nota guardado numa tentativa anterior desta OS. */
function notaGuardada(payload: Json): string | null {
  const id = (payload as { bling?: { notaId?: unknown } } | null)?.bling?.notaId;
  return typeof id === "string" && id.length > 0 ? id : null;
}

/**
 * Id da forma de pagamento na conta da oficina. Best-effort: o app pode não ter
 * essa permissão na Bling; aí a nota segue com o valor e sem a forma.
 */
async function buscarFormaPagamento(
  token: string,
  forma: string,
): Promise<number | null> {
  const tipos = tiposPagamentoBling(forma);
  if (tipos.length === 0) return null;
  const filtro = tipos
    .map((t) => `${encodeURIComponent("tiposPagamentos[]")}=${t}`)
    .join("&");
  const r = await chamar(token, "GET", `/formas-pagamentos?situacao=1&${filtro}`);
  const lista = (r.corpo as { data?: unknown } | null)?.data;
  if (!r.ok || !Array.isArray(lista)) return null;
  const achada = (lista as { id?: unknown; tipoPagamento?: unknown }[]).find(
    (f) => typeof f.tipoPagamento === "number" && tipos.includes(f.tipoPagamento),
  );
  return typeof achada?.id === "number" ? achada.id : null;
}

/**
 * Emite a NFC-e da OS pela Bling e grava o evento. Reaproveita o pacote já
 * montado (só venda) — o mapeador nunca vê custo/lucro.
 */
export async function despacharBling(
  empresaId: string,
  osId: string,
  payload: PayloadFiscal,
): Promise<ResultadoEnvio> {
  const sb = criarClienteServico();
  let notaId: string | null = null;

  // Pacote + a referência da nota na Bling, pra próxima tentativa continuar nela.
  const pacote = (): Json =>
    ({ ...payload, ...(notaId ? { bling: { notaId } } : {}) }) as unknown as Json;

  const gravarErro = async (msg: string): Promise<ResultadoEnvio> => {
    await sb.from("fiscal_eventos").insert({
      empresa_id: empresaId,
      os_id: osId,
      tipo: "emissao",
      status: "erro",
      payload: pacote(),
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
  if (!payload.itens.some((i) => i.tipo === "produto")) {
    return gravarErro(
      "Esta OS não tem peça (produto) para emitir NFC-e. (Serviço será NFS-e, em breve.)",
    );
  }

  const registrarNota = async (corpoNota: unknown): Promise<ResultadoEnvio> => {
    const destino = destinoDaNota(situacaoDaNota(corpoNota));
    if (destino === "recusada" || destino === "encerrada") {
      return gravarErro(
        "A SEFAZ não autorizou a nota. Abra a nota na Bling para ver o motivo.",
      );
    }
    const autorizada = destino === "autorizada";
    const dados = dadosDaNota(corpoNota);
    const { error } = await sb.from("fiscal_eventos").insert({
      empresa_id: empresaId,
      os_id: osId,
      tipo: "emissao",
      status: autorizada ? "confirmado" : "enviado",
      payload: pacote(),
      tentativas: 1,
      ultima_resposta: `Bling nota ${notaId}`,
      numero_nota: autorizada ? dados.numero : null,
      serie: autorizada ? dados.serie : null,
      chave_acesso: autorizada ? dados.chave : null,
      link_pdf: autorizada ? dados.pdf : null,
      link_xml: autorizada ? dados.xml : null,
    });
    if (error) {
      return {
        ok: false,
        erro: "A nota foi enviada à Bling, mas não consegui salvar aqui. Confira na Bling antes de tentar de novo.",
      };
    }
    return { ok: true, status: "enviado" };
  };

  // 1) já existe nota desta OS na Bling? Continua nela.
  const { data: anteriores, error: erroAnteriores } = await sb
    .from("fiscal_eventos")
    .select("payload")
    .eq("empresa_id", empresaId)
    .eq("os_id", osId)
    .eq("tipo", "emissao")
    .order("criado_em", { ascending: false })
    .limit(50);
  if (erroAnteriores) {
    return { ok: false, erro: "Não consegui conferir as notas desta OS. Tente de novo." };
  }
  notaId =
    (anteriores ?? []).map((e) => notaGuardada(e.payload)).find(Boolean) ?? null;

  let numeroAtual: string | null = null;
  if (notaId) {
    const atual = await chamar(token, "GET", `${BLING_NFCE}/${notaId}`);
    if (atual.status === 404) {
      notaId = null; // apagada na Bling: cria outra
    } else if (!atual.ok) {
      // Sem saber a situação, criar ou reenviar poderia duplicar a nota.
      return gravarErro(
        `Não consegui consultar a nota na Bling (HTTP ${atual.status}). Tente de novo em instantes.`,
      );
    } else {
      const destino = destinoDaNota(situacaoDaNota(atual.corpo));
      if (destino === "autorizada" || destino === "processando") {
        return registrarNota(atual.corpo);
      }
      if (destino === "encerrada") notaId = null;
      else numeroAtual = dadosDaNota(atual.corpo).numero;
    }
  }

  // 2) cria a NFC-e, ou atualiza a que ficou parada
  const corpoNfce = mapearNfceBling(
    payload,
    await buscarFormaPagamento(token, payload.pagamento.forma),
  );
  const salva = notaId
    ? await chamar(token, "PUT", `${BLING_NFCE}/${notaId}`, {
        ...corpoNfce,
        ...(numeroAtual ? { numero: numeroAtual } : {}),
      })
    : await chamar(token, "POST", BLING_NFCE, corpoNfce);
  if (!salva.ok) {
    const cru = JSON.stringify(salva.corpo);
    // A Bling recusa conteúdo idêntico ao de uma nota já lançada.
    if (/j[áa]\s+existe|este\s+xml/i.test(cru)) {
      return gravarErro(
        "Essa nota já foi lançada na Bling (conteúdo idêntico a uma existente). Confira as notas na Bling.",
      );
    }
    return gravarErro(`A Bling recusou os dados da nota (HTTP ${salva.status}). ${cru}`);
  }
  notaId = notaId ?? idDaNota(salva.corpo);
  if (!notaId) {
    return gravarErro(
      `A Bling criou a nota mas não devolveu o id. ${JSON.stringify(salva.corpo)}`,
    );
  }

  // 3) envia pra SEFAZ
  const enviada = await chamar(token, "POST", `${BLING_NFCE}/${notaId}/enviar`);
  // Falha de rede ou 5xx é resposta incerta: a releitura abaixo decide.
  if (!enviada.ok && enviada.status >= 400 && enviada.status < 500) {
    return gravarErro(
      `A Bling recusou o envio da nota (HTTP ${enviada.status}). ${JSON.stringify(
        enviada.corpo,
      )}`,
    );
  }

  // 4) relê a nota: só a situação dela diz se foi autorizada
  const relida = await chamar(token, "GET", `${BLING_NFCE}/${notaId}`);
  if (
    !enviada.ok &&
    relida.ok &&
    destinoDaNota(situacaoDaNota(relida.corpo)) === "rascunho"
  ) {
    return gravarErro("A Bling não respondeu ao envio. Tente de novo em instantes.");
  }
  return registrarNota(relida.ok ? relida.corpo : null);
}
