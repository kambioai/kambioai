import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { criarClienteServidor } from "@/lib/supabase/server";

// Confirmação de e-mail do Supabase (recuperação de senha e confirmação de
// cadastro), no padrão SSR oficial.
//
// Por que existe: o fluxo antigo dependia do verificador PKCE guardado no
// localStorage de QUEM iniciou a ação. Se o link do e-mail era aberto em outro
// navegador/aparelho, por um scanner de link do e-mail, ou depois de o token já
// ter sido tocado, a troca falhava e o Supabase caía na Site URL ("/"), que por
// sua vez joga no login. Validando o `token_hash` AQUI no servidor (verifyOtp),
// a sessão é gravada nos cookies e funciona em qualquer navegador — o link cai
// direto na tela certa (ex.: /redefinir-senha), já logado.

const TIPOS_OTP = new Set<EmailOtpType>([
  "recovery",
  "signup",
  "invite",
  "magiclink",
  "email_change",
  "email",
]);

/** Só aceita caminho interno (evita open redirect). */
function destinoSeguro(next: string | null): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return "/";
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const tipo = searchParams.get("type") as EmailOtpType | null;
  const next = destinoSeguro(searchParams.get("next"));

  if (tokenHash && tipo && TIPOS_OTP.has(tipo)) {
    const supabase = await criarClienteServidor();
    const { error } = await supabase.auth.verifyOtp({
      type: tipo,
      token_hash: tokenHash,
    });
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
  }

  // Link inválido, expirado ou já usado: tela amigável pra pedir outro.
  const alvoErro =
    tipo === "recovery"
      ? "/recuperar-senha?erro=link"
      : "/entrar?erro=link";
  return NextResponse.redirect(new URL(alvoErro, origin));
}
