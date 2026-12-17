import "server-only";

import type { criarClienteServico } from "@/lib/supabase/service";

type Service = ReturnType<typeof criarClienteServico>;

/**
 * Apaga em definitivo os logins (`auth.users`) informados que NÃO têm mais
 * nenhum vínculo de membro (em qualquer oficina) e NÃO são admin do SaaS.
 *
 * Usada na exclusão da oficina (CLAUDE.md §11, LGPD): depois que a empresa e
 * seus `membros` já foram removidos, passamos aqui a lista de quem fazia parte
 * dela — patrão, funcionários E gerentes — e cada login some junto, a menos que
 * a pessoa também pertença a outra oficina (aí mantém o acesso) ou seja admin.
 *
 * Best-effort: uma falha num login não interrompe os demais nem desfaz a
 * exclusão dos dados, que é o essencial.
 */
export async function apagarLoginsOrfaos(
  service: Service,
  usuarios: string[],
): Promise<void> {
  for (const usuarioId of [...new Set(usuarios)]) {
    const { count: aindaMembro } = await service
      .from("membros")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", usuarioId);
    if ((aindaMembro ?? 0) > 0) continue; // pertence a outra oficina: mantém

    const { count: ehAdmin } = await service
      .from("admins")
      .select("usuario_id", { count: "exact", head: true })
      .eq("usuario_id", usuarioId);
    if ((ehAdmin ?? 0) > 0) continue; // admin do SaaS: nunca apaga

    try {
      await service.auth.admin.deleteUser(usuarioId);
    } catch {
      // segue: o dado da oficina já foi removido (o essencial para a LGPD)
    }
  }
}
