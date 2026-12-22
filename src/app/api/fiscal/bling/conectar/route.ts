// PLAN-10 Fase 2 — "Conectar com Bling": manda o gestor pra tela de autorização
// da Bling com um `state` assinado (anti-CSRF + amarra à empresa logada).

import { NextResponse } from "next/server";

import {
  BLING_AUTORIZAR_URL,
  CALLBACK_BLING,
  RETORNO_CONFIG,
} from "@/lib/fiscal/bling/constantes";
import { assinarEstado } from "@/lib/fiscal/bling/estado";
import { membroAtual } from "@/lib/permissoes";

export async function GET(req: Request): Promise<Response> {
  const erro = new URL(`${RETORNO_CONFIG}?bling=erro`, req.url);

  const membro = await membroAtual();
  if (!membro || (membro.papel !== "patrao" && membro.papel !== "gerente")) {
    return NextResponse.redirect(erro);
  }

  const clientId = process.env.BLING_CLIENT_ID;
  if (!clientId) return NextResponse.redirect(erro);

  const origem = new URL(req.url).origin;
  const url = new URL(BLING_AUTORIZAR_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", `${origem}${CALLBACK_BLING}`);
  url.searchParams.set("state", assinarEstado(membro.empresaId));

  return NextResponse.redirect(url);
}
