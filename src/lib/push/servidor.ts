import "server-only";

import webpush, { type Urgency } from "web-push";

import type { criarClienteServico } from "@/lib/supabase/service";
import type { Papel } from "@/types";

// Envio de Web Push (CLAUDE.md §2/§8). Só roda no servidor (chave privada VAPID).
// A IA/telas nunca tocam aqui. As inscrições vivem em `push_inscricoes`; quando
// o navegador descarta uma (expira), o provedor responde 404/410 e nós apagamos.

type Svc = ReturnType<typeof criarClienteServico>;

export interface PushPayload {
  titulo: string;
  corpo: string;
  /** Para onde a notificação leva ao ser tocada (rota do app). */
  url?: string;
  /** Agrupa notificações do mesmo assunto (evita empilhar). */
  tag?: string;
  /**
   * Urgência de entrega (web-push / Web Push Protocol). "high" = o celular NÃO
   * segura a mensagem pra poupar bateria; ela chega na hora (avisos de OS paga e
   * de mudança de status). Padrão "normal" (lembretes, resumo). — PLAN-5 Fase 2.
   */
  urgencia?: Urgency;
  /** Segundos que o serviço de push guarda a mensagem se o celular estiver offline. */
  ttl?: number;
}

/** TTL padrão: 1 dia (o padrão do web-push é 4 semanas, longo demais pra avisos). */
const TTL_PADRAO = 86_400;

let configurado = false;

/** True se as chaves VAPID estão no ambiente (sem elas, não há push). */
export function pushConfigurado(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
  );
}

/**
 * O web-push exige que o "subject" do VAPID seja uma URL (`https://`) ou um
 * `mailto:`. Em produção a env `VAPID_SUBJECT` às vezes vem como e-mail puro
 * (ex.: `contato@dominio.com`), o que fazia o `setVapidDetails` lançar
 * "Vapid subject is not a valid URL" e derrubar TODO o envio de push (lembretes,
 * resumo do dia, avisos). Normalizamos: e-mail puro ganha `mailto:`; URL/mailto
 * já válidos passam direto.
 */
function subjectVapid(): string {
  const bruto = (process.env.VAPID_SUBJECT || "").trim();
  if (!bruto) return "mailto:contato@kambio.com.br";
  if (/^(mailto:|https?:\/\/)/i.test(bruto)) return bruto;
  return `mailto:${bruto}`;
}

function garantirConfig(): boolean {
  if (configurado) return true;
  if (!pushConfigurado()) return false;
  webpush.setVapidDetails(
    subjectVapid(),
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );
  configurado = true;
  return true;
}

interface InscricaoRow {
  id: string;
  endpoint: string;
  chaves: unknown; // { p256dh, auth }
}

/**
 * Envia um push para uma lista de inscrições e limpa as que expiraram.
 * Retorna quantas foram entregues. Nunca lança — falha de uma não derruba o lote.
 */
async function enviarParaInscricoes(
  svc: Svc,
  inscricoes: InscricaoRow[],
  payload: PushPayload,
): Promise<number> {
  if (!garantirConfig() || inscricoes.length === 0) return 0;

  // Separa o que o service worker exibe (conteúdo) das opções de transporte
  // (urgência/TTL): estas vão nos headers do Web Push, não no corpo da mensagem.
  const { urgencia, ttl, ...conteudo } = payload;
  const corpo = JSON.stringify(conteudo);
  const opcoes = { urgency: urgencia ?? "normal", TTL: ttl ?? TTL_PADRAO };
  const expiradas: string[] = [];
  let entregues = 0;

  await Promise.all(
    inscricoes.map(async (ins) => {
      const chaves = ins.chaves as { p256dh?: string; auth?: string } | null;
      if (!chaves?.p256dh || !chaves?.auth) {
        expiradas.push(ins.id);
        return;
      }
      try {
        await webpush.sendNotification(
          { endpoint: ins.endpoint, keys: { p256dh: chaves.p256dh, auth: chaves.auth } },
          corpo,
          opcoes,
        );
        entregues += 1;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) expiradas.push(ins.id);
      }
    }),
  );

  if (expiradas.length > 0) {
    await svc.from("push_inscricoes").delete().in("id", expiradas);
  }
  return entregues;
}

/** Push para TODOS os membros ativos de uma empresa (lembretes operacionais). */
export async function enviarPushEmpresa(
  svc: Svc,
  empresaId: string,
  payload: PushPayload,
): Promise<number> {
  const { data } = await svc
    .from("push_inscricoes")
    .select("id, endpoint, chaves")
    .eq("empresa_id", empresaId);
  return enviarParaInscricoes(svc, (data ?? []) as InscricaoRow[], payload);
}

/**
 * Push para os membros ativos de uma empresa com um dos papéis dados, buscando
 * só as inscrições desses usuários. Base de `enviarPushPatrao`/`enviarPushGestores`.
 */
async function enviarPushPorPapel(
  svc: Svc,
  empresaId: string,
  papeis: Papel[],
  payload: PushPayload,
): Promise<number> {
  const { data: membros } = await svc
    .from("membros")
    .select("usuario_id")
    .eq("empresa_id", empresaId)
    .in("papel", papeis)
    .eq("ativo", true);
  const ids = (membros ?? [])
    .map((m) => m.usuario_id)
    .filter((v): v is string => Boolean(v));
  if (ids.length === 0) return 0;

  const { data } = await svc
    .from("push_inscricoes")
    .select("id, endpoint, chaves")
    .eq("empresa_id", empresaId)
    .in("usuario_id", ids);
  return enviarParaInscricoes(svc, (data ?? []) as InscricaoRow[], payload);
}

/**
 * Push só para os PATRÕES ativos de uma empresa (resumo do dia, régua de
 * cobrança — assuntos de dono, nunca do funcionário).
 */
export async function enviarPushPatrao(
  svc: Svc,
  empresaId: string,
  payload: PushPayload,
): Promise<number> {
  return enviarPushPorPapel(svc, empresaId, ["patrao"], payload);
}

/**
 * Push para os GESTORES ativos de uma empresa — patrão E gerente (o gerente é
 * um quase-patrão: vê dinheiro e cuida do estoque). Usado nos avisos de falta e
 * de reposição, que são assunto de quem repõe peça, não do funcionário.
 */
export async function enviarPushGestores(
  svc: Svc,
  empresaId: string,
  payload: PushPayload,
): Promise<number> {
  return enviarPushPorPapel(svc, empresaId, ["patrao", "gerente"], payload);
}
