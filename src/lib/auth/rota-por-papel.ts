import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Descobre para onde mandar o usuário depois do login.
 * Admin do SaaS → painel admin; patrão → Painel; funcionário → Pátio.
 * Tudo lido sob RLS (admins_self / própria associação em membros).
 */
export async function rotaPorPapel(sb: SupabaseClient): Promise<string> {
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return "/entrar";

  const { data: adm } = await sb
    .from("admins")
    .select("usuario_id")
    .eq("usuario_id", user.id)
    .maybeSingle();
  if (adm) return "/admin/visao-geral";

  // Lê o vínculo DO PRÓPRIO usuário (não o primeiro da empresa, que sob RLS
  // poderia ser outro membro). Sem vínculo = conta nova que ainda não criou a
  // oficina → vai pro onboarding, NUNCA de volta pro login (senão vira loop).
  const { data } = await sb
    .from("membros")
    .select("papel")
    .eq("usuario_id", user.id)
    .eq("ativo", true)
    .maybeSingle();
  if (!data) return "/comecar";
  // Gerente usa as telas do patrão (com dinheiro); funcionário vai pro Pátio.
  return data.papel === "funcionario"
    ? "/funcionario/patio"
    : "/patrao/painel";
}
