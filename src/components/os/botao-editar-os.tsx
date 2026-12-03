"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

import {
  ModalCorrigir,
  type ItemCatalogoEdit,
} from "@/components/cartao-confirmacao/modal-corrigir";
import { Button } from "@/components/ui/button";
import type { IntentOS } from "@/server/voz-core";

/**
 * Abrir e editar uma OS/orçamento (PLAN-3 Fase 4 / #3.1). Reusa o modal de
 * correção da voz: muda placa/quantidade/pagamento e adiciona itens do catálogo.
 * O servidor recalcula tudo (nunca confia na tela) e grava via atualizar_os.
 */
export function BotaoEditarOS({
  osId,
  intent,
  rotulos,
  mostrarDinheiro,
  catalogo,
}: {
  osId: string;
  intent: IntentOS;
  rotulos: string[];
  mostrarDinheiro: boolean;
  catalogo: ItemCatalogoEdit[];
}) {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(novo: IntentOS) {
    setOcupado(true);
    setErro(null);
    try {
      const res = await fetch("/api/os/editar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ osId, intent: novo }),
      });
      const json = await res.json();
      setOcupado(false);
      if (!res.ok) {
        setErro(json.erro ?? "Não consegui salvar a edição.");
        return;
      }
      setAberto(false);
      router.refresh();
    } catch {
      setOcupado(false);
      setErro("Falha de conexão. Tente de novo.");
    }
  }

  return (
    <>
      <Button
        variant="secundario"
        className="w-full"
        onClick={() => {
          setErro(null);
          setAberto(true);
        }}
      >
        <Pencil className="h-5 w-5" aria-hidden="true" />
        Editar
      </Button>

      {aberto ? (
        <ModalCorrigir
          intent={intent}
          rotulos={rotulos}
          mostrarDinheiro={mostrarDinheiro}
          catalogo={catalogo}
          erro={erro}
          ocupado={ocupado}
          textoAplicar="Salvar"
          textoOcupado="Salvando..."
          onAplicar={salvar}
          onFechar={() => setAberto(false)}
        />
      ) : null}
    </>
  );
}
