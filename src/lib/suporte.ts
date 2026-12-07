// Canal de suporte oficial da oficina → Kambio (PLAN-6 Fase 3).
//
// WhatsApp (17) 93618-9694. O número fica NUMA constante só aqui, pra não
// espalhar pelo código — se mudar, muda num lugar. O admin NÃO expõe
// nome/telefone/e-mail do patrão (LGPD): o contato é sempre oficina → Kambio
// por este canal, nunca o contrário.

/** Número do WhatsApp do suporte no formato do wa.me (DDI 55 + DDD + número). */
const NUMERO_WHATSAPP_SUPORTE = "5517936189694";

/** Mensagem que já vem digitada quando a oficina abre o WhatsApp. */
const MENSAGEM_PADRAO = "Olá, preciso de ajuda com o Kambio.";

/** Número formatado para exibição/acessibilidade. */
export const TELEFONE_SUPORTE_EXIBICAO = "(17) 93618-9694";

/** Monta o link wa.me com uma mensagem pré-preenchida (padrão se nada vier). */
export function linkWhatsappSuporte(mensagem: string = MENSAGEM_PADRAO): string {
  return `https://wa.me/${NUMERO_WHATSAPP_SUPORTE}?text=${encodeURIComponent(mensagem)}`;
}

/** Link pronto com a mensagem padrão. */
export const LINK_WHATSAPP_SUPORTE = linkWhatsappSuporte();
