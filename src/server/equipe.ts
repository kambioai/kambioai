"use server";

import { randomBytes } from "node:crypto";

import { z } from "zod";

import { sincronizarAssinaturaFuncionarios } from "@/server/assinatura";
import { enviarEmail, urlApp } from "@/lib/email/cliente";
import { EmailConvite } from "@/lib/email/templates/convite";
import { membroAtual } from "@/lib/permissoes";
import { podeGerenciar } from "@/lib/permissoes/equipe";
import { criarClienteServidor } from "@/lib/supabase/server";
import { criarClienteServico } from "@/lib/supabase/service";

// Escrita da equipe (CLAUDE.md §3, §11): tudo no SERVIDOR, com a service role.
// O usuário logado NÃO grava `membros` nem `convites` direto (migração 0055) —
// senão daria pra reativar gente por fora, sem a cobrança do extra. Por isso cada
// ação aqui confere papel e empresa antes de gravar. O "aceitar convite" fica numa
// rota à parte, porque quem aceita ainda não é membro.

const SEM_PRO =
  "Funcionários são do plano PRO. Faça o upgrade pra liberar a equipe.";

type Resultado<T = undefined> =
  | ({ ok: true } & (T extends undefined ? object : T))
  | { ok: false; erro: string };

async function planoPro(empresaId: string): Promise<boolean> {
  const { data } = await criarClienteServico()
    .from("empresas")
    .select("plano")
    .eq("id", empresaId)
    .maybeSingle();
  return data?.plano === "pro";
}

/**
 * Quem está logado + o membro alvo, já conferido: mesma empresa e papel que ele
 * pode gerenciar. É a barreira das ações abaixo, que gravam com a service role.
 */
async function alvoDaEquipe(membroId: string) {
  const quem = await membroAtual();
  if (!quem || !z.string().uuid().safeParse(membroId).success) return null;
  const { data: alvo } = await criarClienteServico()
    .from("membros")
    .select("id, usuario_id, papel, ativo")
    .eq("id", membroId)
    .eq("empresa_id", quem.empresaId)
    .maybeSingle();
  if (!alvo || !podeGerenciar(quem.papel, alvo.papel)) return null;
  return { quem, alvo };
}

const conviteSchema = z.object({
  nome: z.string().min(2, "Informe o nome do funcionário."),
  email: z
    .string()
    .email("E-mail inválido.")
    .optional()
    .or(z.literal(""))
    .transform((v) => (v ? v : undefined)),
  // PLAN-5 Fase 6: o convite pode ser de funcionário ou de gerente. Só o patrão
  // convida gerente (validado abaixo, no servidor, além da RLS de `convites`).
  papel: z.enum(["funcionario", "gerente"]).default("funcionario"),
});

/** Cria um convite e devolve o token para montar o link copiável. */
export async function criarConvite(
  // `z.input`: `papel` tem default, então é OPCIONAL para quem chama (o
  // onboarding convida sem papel = funcionário; a Equipe manda o papel escolhido).
  entrada: z.input<typeof conviteSchema>,
): Promise<Resultado<{ token: string }>> {
  const parsed = conviteSchema.safeParse(entrada);
  if (!parsed.success) {
    return { ok: false, erro: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  // Quem convida: patrão convida qualquer papel; gerente só funcionário.
  const quem = await membroAtual();
  if (!quem || (quem.papel !== "patrao" && quem.papel !== "gerente")) {
    return { ok: false, erro: "Sem permissão para convidar." };
  }
  if (parsed.data.papel === "gerente" && quem.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode convidar um gerente." };
  }

  const sb = await criarClienteServidor();
  const empresaId = quem.empresaId;

  // Funcionário é do plano PRO. No Básico, convidar é bloqueado (a tela mostra o
  // upgrade) — assim não há troca de plano "silenciosa" ao convidar.
  if (!(await planoPro(empresaId))) return { ok: false, erro: SEM_PRO };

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

  const { error } = await criarClienteServico().from("convites").insert({
    empresa_id: empresaId,
    token,
    nome: parsed.data.nome.trim(),
    email: parsed.data.email ?? null,
    papel: parsed.data.papel,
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

  // Convidar NÃO cobra nada: o assento extra só é cobrado quando a pessoa ACEITA
  // o convite e finaliza o cadastro (ver api/convite/aceitar).
  return { ok: true, token };
}

/** Cancela um convite ainda não usado. */
export async function cancelarConvite(id: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(id).success)
    return { ok: false, erro: "Convite inválido." };

  const sb = await criarClienteServidor();
  const { error } = await sb.from("convites").delete().eq("id", id).eq("usado", false);
  if (error) return { ok: false, erro: "Não consegui cancelar o convite." };

  // Nada a cobrar/creditar: convite pendente não conta assento (a cobrança é no
  // aceite). Não mexe na assinatura.
  return { ok: true };
}

/** Liga/desliga o acesso de um funcionário (desativar corta o acesso na hora). */
export async function definirAtivoFuncionario(
  membroId: string,
  ativo: boolean,
): Promise<Resultado> {
  const ctx = await alvoDaEquipe(membroId);
  // Ligar/desligar vale só pra funcionário (gerente se rebaixa ou se exclui).
  if (!ctx || ctx.alvo.papel !== "funcionario") {
    return { ok: false, erro: "Funcionário não encontrado." };
  }
  const { quem, alvo } = ctx;
  if (alvo.ativo === ativo) return { ok: true };
  // No Básico não há equipe: reativar exigiria o PRO, como convidar.
  if (ativo && !(await planoPro(quem.empresaId))) {
    return { ok: false, erro: SEM_PRO };
  }

  const svc = criarClienteServico();
  const { error } = await svc
    .from("membros")
    .update({ ativo })
    .eq("id", alvo.id);
  if (error) return { ok: false, erro: "Não consegui atualizar o funcionário." };

  // Ajusta a quantidade de adicionais na assinatura. REATIVAR (ativo=true) é um
  // aumento: cobra o extra na hora — se o cartão não passar, DESFAZ a reativação
  // e devolve o erro (não deixa o acesso voltar sem pagar). DESATIVAR só credita.
  const sync = await sincronizarAssinaturaFuncionarios(quem.empresaId);
  if (ativo && !sync.ok) {
    await svc.from("membros").update({ ativo: false }).eq("id", alvo.id);
    return { ok: false, erro: sync.erro };
  }
  return { ok: true };
}

/**
 * Exclui a conta de um membro da equipe (funcionário OU gerente) de vez. Apaga o
 * login: a FK `membros.usuario_id → auth.users ON DELETE CASCADE` remove o
 * vínculo e as inscrições de push junto. **As OS que a pessoa registrou NUNCA são
 * apagadas** — o `autor_id` vira nulo (FK `ON DELETE SET NULL`), mas o NOME de
 * quem registrou fica gravado em `ordens_servico.autor_nome` (migração 0043), então
 * o Pátio segue mostrando "Registrado por <nome>" pra sempre. Libera o e-mail para
 * um novo convite.
 *
 * Permissão (PLAN-5 Fase 6): o PATRÃO exclui funcionário E gerente; o GERENTE só
 * exclui FUNCIONÁRIO (nunca outro gerente nem o patrão) — ver `alvoDaEquipe`.
 */
export async function excluirFuncionario(membroId: string): Promise<Resultado> {
  const ctx = await alvoDaEquipe(membroId);
  if (!ctx) return { ok: false, erro: "Membro não encontrado." };
  const { quem, alvo } = ctx;

  const svc = criarClienteServico();
  if (alvo.usuario_id) {
    const { error } = await svc.auth.admin.deleteUser(alvo.usuario_id);
    if (error) return { ok: false, erro: "Não consegui excluir o funcionário." };
  } else {
    // Convite aceito sempre cria usuário; mas, por segurança, cobre o caso sem
    // login apagando a própria linha de vínculo.
    const { error } = await svc.from("membros").delete().eq("id", alvo.id);
    if (error) return { ok: false, erro: "Não consegui excluir o funcionário." };
  }

  await sincronizarAssinaturaFuncionarios(quem.empresaId);
  return { ok: true };
}

/**
 * Troca o papel de um membro entre funcionário e gerente (PLAN-5 Fase 6). SÓ o
 * patrão faz isso — o gerente NÃO cria nem remove outros gerentes, e no próprio
 * patrão ninguém mexe. Os dois papeis contam como assento pago, então
 * a conta da assinatura não muda (não chamamos o Stripe).
 */
export async function alterarPapelMembro(
  membroId: string,
  novoPapel: "funcionario" | "gerente",
): Promise<Resultado> {
  if (novoPapel !== "funcionario" && novoPapel !== "gerente")
    return { ok: false, erro: "Papel inválido." };

  const ctx = await alvoDaEquipe(membroId);
  if (!ctx) return { ok: false, erro: "Membro não encontrado." };
  if (ctx.quem.papel !== "patrao") {
    return { ok: false, erro: "Só o dono pode mudar o papel da equipe." };
  }
  const { alvo } = ctx;
  if (alvo.papel === novoPapel) return { ok: true };

  const { error } = await criarClienteServico()
    .from("membros")
    .update({ papel: novoPapel })
    .eq("id", alvo.id);
  if (error) return { ok: false, erro: "Não consegui mudar o papel." };
  return { ok: true };
}

/**
 * Reenvia o e-mail de um convite ainda não aceito (PLAN-5 Fase 6). Patrão e
 * gerente podem — mas a RLS de `convites` só deixa o gerente enxergar convites
 * de FUNCIONÁRIO, então ele nunca reenvia um convite de gerente. Sem e-mail no
 * convite, orienta a copiar o link.
 */
export async function reenviarConvite(id: string): Promise<Resultado> {
  if (!z.string().uuid().safeParse(id).success)
    return { ok: false, erro: "Convite inválido." };

  const sb = await criarClienteServidor();
  const { data: conv } = await sb
    .from("convites")
    .select("nome, email, token, empresa_id, usado")
    .eq("id", id)
    .maybeSingle();
  if (!conv || conv.usado) return { ok: false, erro: "Convite não encontrado." };
  if (!conv.email) {
    return {
      ok: false,
      erro: "Esse convite não tem e-mail. Copie o link e mande pra pessoa.",
    };
  }

  const { data: emp } = await sb
    .from("empresas")
    .select("nome")
    .eq("id", conv.empresa_id)
    .maybeSingle();

  await enviarEmail({
    to: conv.email,
    subject: `${emp?.nome ?? "Sua oficina"} te convidou para o Kambio`,
    react: EmailConvite({
      nome: conv.nome,
      oficina: emp?.nome ?? "a oficina",
      link: urlApp(`/convite/${conv.token}`),
    }),
  });
  return { ok: true };
}
