"use server";

import { randomBytes } from "node:crypto";

import { z } from "zod";

import { sincronizarAssinaturaFuncionarios } from "@/server/assinatura";
import { enviarEmail, urlApp } from "@/lib/email/cliente";
import { EmailConvite } from "@/lib/email/templates/convite";
import { membroAtual } from "@/lib/permissoes";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/service";

// Escrita da equipe (CLAUDE.md §3, §11): tudo no SERVIDOR, sob RLS. As policies
// de `convites` e `membros` só liberam o PATRÃO da empresa — a tela é a segunda
// barreira, não a única. O "aceitar convite" fica numa rota à parte (service
// role), porque quem aceita ainda não é membro.

type Resultado<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : T))
  | { ok: false; erro: string };

async function empresaDoUsuario(
  sb: Awaited<ReturnType<typeof criarClienteServidor>>,
): Promise<string | null> {
  const { data } = await sb.from("empresas").select("id").limit(1).maybeSingle();
  return data?.id ?? null;
}

const conviteSchema = z.object({
  nome: z.string().min(2, "Informe o nome do funcionário."),
  email: z
    .string()
    .email("E-mail inválido.")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
});

/** Cria um convite e devolve o token para montar o link copiável. */
export async function criarConvite(
  entrada: z.infer<typeof conviteSchema>,
): Promise<Resultado<{ token: string }>> {
  const parsed = conviteSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  const sb = await criarClienteServidor();
  const empresaId = await empresaDoUsuario(sb);
  if (!empresaId) return { ok: false, erro: "Oficina não encontrada." };

  // Funcionário é do plano PRO. No Básico, convidar é bloqueado (a tela mostra o
  // upgrade) — assim não há troca de plano "silenciosa" ao convidar.
  const { data: empPlano } = await sb
    .from("empresas")
    .select("plano")
    .eq("id", empresaId)
    .maybeSingle();
  if (empPlano?.plano !== "pro") {
    return {
      ok: false,
      erro: "Funcionários são do plano PRO. Faça o upgrade para convidar.",
    };
  }

  // M6.2 — se o e-mail já tem conta no Kambio, avisa em vez de criar um convite
  // que não pode ser aceito (o cadastro recusa e-mail repetido). Todo membro
  // (patrão ou funcionário) tem linha em `membros` com e-mail; checa com a
  // service role (precisa olhar fora da própria empresa). ilike = sem diferença
  // de maiúsculas; escapa os coringas `%`/`_` para casar o e-mail ao pé da letra.
  if (parsed.data.email) {
    const padrao = parsed.data.email
      .trim()
      .toLowerCase()
      .replace(/([%_\\])/g, "\\$1");
    const { data: jaTemConta } = await criarClienteServico()
      .from("membros")
      .select("id")
      .ilike("email", padrao)
      .limit(1)
      .maybeSingle();
    if (jaTemConta) {
      return {
        ok: false,
        erro:
          "Já existe uma conta no Kambio com esse e-mail. Peça para a pessoa entrar com ela, ou use outro e-mail.",
      };
    }
  }

  const {
    data: { user },
  } = await sb.auth.getUser();

  const token = randomBytes(24).toString("base64url");

  const { error } = await sb.from("convites").insert({
    empresa_id: empresaId,
    token,
    nome: parsed.data.nome.trim(),
    email: parsed.data.email ?? null,
    papel: "funcionario",
    criado_por: user?.id ?? null,
  });
  if (error) return { ok: false, erro: "Não consegui criar o convite." };

  // Se veio e-mail, manda o convite (best-effort: o link copiável é o plano B).
  if (parsed.data.email) {
    const { data: emp } = await sb
      .from("empresas")
      .select("nome")
      .eq("id", empresaId)
      .maybeSingle();
    await enviarEmail({
      to: parsed.data.email,
      subject: `${emp?.nome ?? "Sua oficina"} te convidou para o Kambio`,
      react: EmailConvite({
        nome: parsed.data.nome.trim(),
        oficina: emp?.nome ?? "a oficina",
        link: urlApp(`/convite/${token}`),
      }),
    });
  }

  // O convite já conta como "vaga": ajusta a assinatura (Básico↔PRO e extras).
  await sincronizarAssinaturaFuncionarios(empresaId);

  return { ok: true, token };
}

/** Cancela um convite ainda não usado. */
export async function cancelarConvite(id: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(id).success)
    return { ok: false, erro: "Convite inválido." };

  const sb = await criarClienteServidor();
  const { data: conv } = await sb
    .from("convites")
    .select("empresa_id")
    .eq("id", id)
    .maybeSingle();
  const { error } = await sb.from("convites").delete().eq("id", id).eq("usado", false);
  if (error) return { ok: false, erro: "Não consegui cancelar o convite." };

  // Cancelar o convite libera a vaga: baixa a assinatura.
  if (conv?.empresa_id) {
    await sincronizarAssinaturaFuncionarios(conv.empresa_id);
  }
  return { ok: true };
}

/** Liga/desliga o acesso de um funcionário (desativar corta o acesso na hora). */
export async function definirAtivoFuncionario(
  membroId: string,
  ativo: boolean,
): Promise<Resultado> {
  if (!z.string().uuid().safeParse(membroId).success)
    return { ok: false, erro: "Funcionário inválido." };

  const sb = await criarClienteServidor();
  // A RLS só deixa o patrão alterar `membros` da própria empresa; e a policy
  // impede mexer em quem é patrão (papel = funcionario no filtro).
  const { data: atualizado, error } = await sb
    .from("membros")
    .update({ ativo })
    .eq("id", membroId)
    .eq("papel", "funcionario")
    .select("empresa_id")
    .maybeSingle();
  if (error) return { ok: false, erro: "Não consegui atualizar o funcionário." };

  // Ativar/desativar muda a conta da assinatura (Básico↔PRO e adicionais).
  if (atualizado?.empresa_id) {
    await sincronizarAssinaturaFuncionarios(atualizado.empresa_id);
  }
  return { ok: true };
}

/**
 * Exclui um funcionário de vez (M6.3). Apaga a conta de login: a FK
 * `membros.usuario_id → auth.users ON DELETE CASCADE` remove o vínculo e as
 * inscrições de push junto; as OS que ele registrou ficam no histórico com
 * `autor_id` nulo (FK `ON DELETE SET NULL`). Libera o e-mail para um novo
 * convite. Service role + checagem manual de tenant (o patrão da própria
 * empresa, alvo = funcionário dessa empresa) — a service role fura a RLS.
 */
export async function excluirFuncionario(membroId: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(membroId).success)
    return { ok: false, erro: "Funcionário inválido." };

  const membro = await membroAtual();
  if (!membro || membro.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode excluir funcionário." };
  }

  const svc = criarClienteServico();
  const { data: alvo } = await svc
    .from("membros")
    .select("usuario_id, empresa_id, papel")
    .eq("id", membroId)
    .maybeSingle();
  if (
    !alvo ||
    alvo.papel !== "funcionario" ||
    alvo.empresa_id !== membro.empresaId
  ) {
    return { ok: false, erro: "Funcionário não encontrado." };
  }

  if (alvo.usuario_id) {
    const { error } = await svc.auth.admin.deleteUser(alvo.usuario_id);
    if (error) return { ok: false, erro: "Não consegui excluir o funcionário." };
  } else {
    // Convite aceito sempre cria usuário; mas, por segurança, cobre o caso sem
    // login apagando a própria linha de vínculo.
    const { error } = await svc.from("membros").delete().eq("id", membroId);
    if (error) return { ok: false, erro: "Não consegui excluir o funcionário." };
  }

  await sincronizarAssinaturaFuncionarios(membro.empresaId);
  return { ok: true };
}
