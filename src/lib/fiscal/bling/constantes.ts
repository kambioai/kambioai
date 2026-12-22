// PLAN-10 Fase 2 — Constantes do OAuth da Bling.
//
// ⚠️ CONFIRMAR contra a doc oficial da Bling (API v3) ao ligar de verdade — não
// foi possível abrir a doc neste ambiente. Ficam centralizadas aqui pra trocar
// num lugar só. O app é registrado UMA vez no portal da Bling (nível Kambio);
// client_id/secret vêm do env (BLING_CLIENT_ID / BLING_CLIENT_SECRET).

/** Endpoint de autorização (o dono é mandado pra cá pra autorizar). */
export const BLING_AUTORIZAR_URL =
  "https://www.bling.com.br/Api/v3/oauth/authorize";

/** Endpoint de troca/renovação de token (Basic auth client_id:secret). */
export const BLING_TOKEN_URL = "https://www.bling.com.br/Api/v3/oauth/token";

/** Caminho do callback no Kambio (deve bater com o redirect do app na Bling). */
export const CALLBACK_BLING = "/api/fiscal/bling/callback";

/** Pra onde o fluxo volta (tela de config), com o resultado na query. */
export const RETORNO_CONFIG = "/patrao/conta/nota-fiscal";

/**
 * redirect_uri FIXO do OAuth — a partir da URL oficial do app (a mesma que
 * e-mails/Stripe usam), NUNCA do domínio que o usuário abriu. A Bling exige que
 * esse valor seja IDÊNTICO ao cadastrado no app dela e igual nas duas etapas
 * (authorize + token); montar pelo host do request quebrava com www/.vercel.app.
 * Deve bater, caractere por caractere, com o redirect do app na Bling:
 *   <NEXT_PUBLIC_APP_URL>/api/fiscal/bling/callback
 */
export function redirectUriBling(): string {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  return `${base}${CALLBACK_BLING}`;
}

// ── API REST (recursos fiscais) ──────────────────────────────────────────────
// Base dos recursos da API v3 (diferente do host de OAuth acima).
export const BLING_API_BASE = "https://api.bling.com.br/Api/v3";

/**
 * Recurso de **NFC-e** (modelo 65 — "Notas Fiscais de Consumidor Eletrônicas").
 * É a nota de **balcão/consumidor**: dispensa endereço do destinatário ("CPF na
 * nota" basta), ao contrário da NF-e (modelo 55, que exige endereço e por isso
 * travava a emissão). O envio/leitura seguem o mesmo padrão do `/nfe` que já
 * funcionou: `POST /nfce` (cria) · `POST /nfce/{id}/enviar` (emite) ·
 * `GET /nfce/{id}` (relê).
 *
 * ⚠️ Caminho exato da API v3 a confirmar contra a 1ª resposta real — se a Bling
 * devolver 404 aqui, é só trocar este valor (tudo passa por ele).
 */
export const BLING_NFCE = "/nfce";

/** Recurso de NF-e (modelo 55) — reservado p/ cliente PJ (frota) no futuro. */
export const BLING_NFE = "/nfe";
