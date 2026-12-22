// PLAN-10 Fase 2 — Callback do OAuth da Bling. A Bling redireciona pra cá com
// `code` + `state`. Verificamos o state (assinatura + validade + empresa),
// conferimos a sessão logada (defesa em profundidade) e trocamos o code por
// token, que é guardado cifrado. Volta pra tela de config com o resultado.

import { NextResponse } from "next/server";

import { RETORNO_CONFIG } from "@/lib/fiscal/bling/constantes";
import { verificarEstado } from "@/lib/fiscal/bling/estado";
import { conectarBling } from "@/lib/fiscal/bling/oauth";
import { membroAtual } from "@/lib/permissoes";

export async function GET(req: Request): Promise<Response> {
  const ok = new URL(`${RETORNO_CONFIG}?bling=conectado`, req.url);
  const erro = new URL(`${RETORNO_CONFIG}?bling=erro`, req.url);

  const q = new URL(req.url).searchParams;
  const code = q.get("code");
  const state = q.get("state");
  if (!code || !state) return NextResponse.redirect(erro);

  const empresaDoState = verificarEstado(state);
  if (!empresaDoState) return NextResponse.redirect(erro);

  // Defesa em profundidade: a sessão atual tem que ser gestor DESSA empresa.
  const membro = await membroAtual();
  if (
    !membro ||
    membro.empresaId !== empresaDoState ||
    (membro.papel !== "patrao" && membro.papel !== "gerente")
  ) {
    return NextResponse.redirect(erro);
  }

  const conectou = await conectarBling(empresaDoState, code);
  return NextResponse.redirect(conectou ? ok : erro);
}
