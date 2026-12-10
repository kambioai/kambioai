import { NextResponse } from "next/server";

import { interpretarAudio, interpretarTexto } from "@/lib/ia/cliente";
import { montarPrompt } from "@/lib/ia/prompt";
import { criarClienteServico } from "@/lib/supabase/service";
import {
  carregarContexto,
  intentDaResposta,
  montarCartaoLembrete,
  processar,
} from "@/server/voz-core";

// Interpretar áudio pode levar alguns segundos (transcrição + JSON); damos
// folga para não ser cortado pela Vercel antes de responder.
export const runtime = "nodejs";
export const maxDuration = 30;

// POST /api/voz — recebe áudio (FormData "audio") OU texto (FormData "texto"),
// interpreta no Groq (Whisper + gpt-oss), calcula no servidor e devolve o cartão.
export async function POST(req: Request) {
  const ctx = await carregarContexto();
  if (!ctx) {
    return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
  }

  const form = await req.formData();
  const texto = form.get("texto");
  const audio = form.get("audio");

  const prompt = montarPrompt({
    papel: ctx.papel,
    catalogo: ctx.itensContexto,
    veiculosRecentes: ctx.veiculos,
    agoraISO: new Date().toLocaleString("sv-SE", {
      timeZone: "America/Sao_Paulo",
    }),
  });

  const r =
    typeof texto === "string" && texto.trim() !== ""
      ? await interpretarTexto({ texto, prompt })
      : audio instanceof File
        ? await interpretarAudio({
            audioBase64: Buffer.from(await audio.arrayBuffer()).toString(
              "base64",
            ),
            mimeType: audio.type || "audio/webm",
            prompt,
          })
        : null;

  if (r === null) {
    return NextResponse.json({ erro: "Envie áudio ou texto." }, { status: 400 });
  }
  if (!r.ok) {
    // Registra o motivo real no log do servidor (Vercel). Erros de ÁUDIO
    // (silêncio, mic mudo) têm mensagem segura e específica — mostramos ela, em
    // vez de mascarar tudo como "não entendi" (era o que confundia o
    // funcionário no celular). Erros técnicos (JSON/schema) viram o genérico.
    console.error("[voz] IA falhou:", r.erro);
    // Captura a frase que a IA não entendeu (PLAN-7 F6): só quando há
    // transcrição — ou seja, quando a INTERPRETAÇÃO falhou (o áudio foi
    // transcrito, ou o texto foi digitado). Falha de captura de áudio
    // (silêncio/mic) não tem frase e não entra. O admin lê em "Uso da IA".
    if (r.transcricao && r.transcricao.trim() !== "") {
      try {
        await criarClienteServico().from("frases_nao_entendidas").insert({
          empresa_id: ctx.empresaId,
          transcricao: r.transcricao.slice(0, 2000),
          motivo: r.erro.slice(0, 500),
        });
      } catch {
        // log best-effort; nunca bloqueia a resposta ao usuário
      }
    }
    return NextResponse.json(
      {
        erro: r.mostrarAoUsuario
          ? r.erro
          : "Não entendi. Tente de novo ou digite.",
      },
      { status: 502 },
    );
  }

  // Registra o uso da IA (servidor; uso_ia não é acessível pelo app). Guardamos
  // os INSUMOS (tokens + segundos de áudio) — o custo do mês é calculado no
  // admin a partir deles (cada chamada custa fração de centavo). O `usoIaId`
  // volta pro cliente pra marcar `corrigido=true` se o cartão for editado. — F1.
  let usoIaId: string | null = null;
  try {
    const { data } = await criarClienteServico()
      .from("uso_ia")
      .insert({
        empresa_id: ctx.empresaId,
        tokens_entrada: r.uso.tokensEntrada,
        tokens_saida: r.uso.tokensSaida,
        segundos_audio: r.uso.segundosAudio,
      })
      .select("id")
      .single();
    usoIaId = data?.id ?? null;
  } catch {
    // não bloqueia o fluxo se o log falhar
  }

  // Lembrete tem fluxo próprio (CLAUDE.md §8): cartão sem dinheiro, salvo em
  // `lembretes`. Qualquer papel pode criar um lembrete.
  if (r.dados.intencao === "lembrete") {
    return NextResponse.json({
      tipo: "lembrete",
      lembrete: montarCartaoLembrete(r.dados),
    });
  }

  const intent = intentDaResposta(r.dados);
  const { cartao } = processar(ctx, intent);
  return NextResponse.json({ tipo: "os", cartao, usoIaId });
}
