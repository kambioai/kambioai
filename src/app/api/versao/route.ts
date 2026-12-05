import { NextResponse } from "next/server";

// Versão do deploy atual (SHA do commit na Vercel; "dev" localmente). O botão
// "Baixar app / Atualizar" (src/components/pwa/botao-app.tsx) compara isto com a
// versão que o navegador carregou — quando sobe um commit novo, os valores
// divergem e o botão oferece "Atualizar". Sempre sem cache.
export const dynamic = "force-dynamic";

export function GET() {
  const versao = process.env.VERCEL_GIT_COMMIT_SHA ?? "dev";
  return NextResponse.json(
    { versao },
    { headers: { "Cache-Control": "no-store" } },
  );
}
