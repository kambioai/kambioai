import { MessageCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Cartao, CartaoTitulo } from "@/components/ui/cartao";
import { LINK_WHATSAPP_SUPORTE, TELEFONE_SUPORTE_EXIBICAO } from "@/lib/suporte";

/**
 * Card "Falar com suporte" na Conta (patrão, funcionário e gerente — PLAN-6
 * Fase 3). Abre o WhatsApp oficial do Kambio em nova aba com uma mensagem já
 * digitada. Sem backend: é só um link. O `<a>` dentro de `Button asChild`
 * mantém a identidade visual (botão secundário, área de toque ≥ 48px).
 */
export function Suporte() {
  return (
    <Cartao>
      <CartaoTitulo>Precisa de ajuda?</CartaoTitulo>
      <p className="mt-1 text-corpo text-texto-secundario">
        Fale com o suporte do Kambio no WhatsApp — a gente responde por lá.
      </p>
      <Button asChild variant="secundario" className="mt-3 w-full">
        <a
          href={LINK_WHATSAPP_SUPORTE}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Falar com o suporte do Kambio no WhatsApp ${TELEFONE_SUPORTE_EXIBICAO}`}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          Falar com suporte
        </a>
      </Button>
    </Cartao>
  );
}
