import { afterAll, describe, expect, it } from "vitest";

import { apagarLoginsOrfaos } from "@/server/exclusao";
import { criarClienteServico } from "@/lib/supabase/service";
import { admin, temSupabase } from "./apoio-supabase";

// Exclusão da oficina (CLAUDE.md §11, LGPD): ao excluir a conta, os logins de
// TODA a equipe (patrão, funcionários E gerentes) são apagados junto — menos
// quem também pertence a outra oficina ou é admin do SaaS.

const d = temSupabase ? describe : describe.skip;

const SENHA = "Senha-De-Teste-123";

d("exclusão da oficina apaga os logins da equipe", () => {
  const empresas: string[] = [];
  const users: string[] = [];

  async function criarUser(email: string): Promise<string> {
    const { data, error } = await admin().auth.admin.createUser({
      email,
      password: SENHA,
      email_confirm: true,
    });
    if (error || !data.user) throw new Error("createUser: " + error?.message);
    users.push(data.user.id);
    return data.user.id;
  }

  async function existe(id: string): Promise<boolean> {
    const { data } = await admin().auth.admin.getUserById(id);
    return Boolean(data?.user);
  }

  afterAll(async () => {
    const a = admin();
    for (const id of empresas) await a.from("empresas").delete().eq("id", id);
    for (const id of users) {
      try {
        await a.auth.admin.deleteUser(id);
      } catch {
        /* já apagado pelo teste */
      }
    }
  });

  it("apaga patrão, funcionário e gerente; mantém quem está em outra oficina e o admin", async () => {
    const a = admin();
    const selo = Date.now();

    // Equipe da oficina A (a que será excluída).
    const patrao = await criarUser(`patrao-${selo}@teste.kambio`);
    const func = await criarUser(`func-${selo}@teste.kambio`);
    const gerente = await criarUser(`gerente-${selo}@teste.kambio`);
    // Pessoa que trabalha em A e TAMBÉM em outra oficina (B).
    const compart = await criarUser(`compart-${selo}@teste.kambio`);
    // Admin do SaaS, que por acaso também é membro de A.
    const adminU = await criarUser(`admin-${selo}@teste.kambio`);

    const { data: empA } = await a
      .from("empresas")
      .insert({ nome: `A ${selo}`, segmento: "oficina_moto" })
      .select("id")
      .single();
    const { data: empB } = await a
      .from("empresas")
      .insert({ nome: `B ${selo}`, segmento: "oficina_moto" })
      .select("id")
      .single();
    if (!empA || !empB) throw new Error("não criei as empresas");
    empresas.push(empA.id, empB.id);

    await a.from("membros").insert([
      { usuario_id: patrao, empresa_id: empA.id, papel: "patrao", ativo: true },
      { usuario_id: func, empresa_id: empA.id, papel: "funcionario", ativo: true },
      { usuario_id: gerente, empresa_id: empA.id, papel: "gerente", ativo: true },
      { usuario_id: compart, empresa_id: empA.id, papel: "funcionario", ativo: true },
      { usuario_id: adminU, empresa_id: empA.id, papel: "funcionario", ativo: true },
      // compart também é da oficina B:
      { usuario_id: compart, empresa_id: empB.id, papel: "funcionario", ativo: true },
    ]);
    await a.from("admins").insert({ usuario_id: adminU });

    // Fluxo da exclusão: coleta os membros de A ANTES, remove a empresa A
    // (cascade apaga os membros de A) e apaga os logins órfãos.
    const { data: membrosA } = await a
      .from("membros")
      .select("usuario_id")
      .eq("empresa_id", empA.id);
    const usuariosA = [...new Set((membrosA ?? []).map((m) => m.usuario_id))];

    await a.from("empresas").delete().eq("id", empA.id);
    await apagarLoginsOrfaos(criarClienteServico(), usuariosA);

    // Equipe exclusiva de A → apagada.
    expect(await existe(patrao)).toBe(false);
    expect(await existe(func)).toBe(false);
    expect(await existe(gerente)).toBe(false);
    // Quem também é de B → mantém o login.
    expect(await existe(compart)).toBe(true);
    // Admin do SaaS → nunca apaga.
    expect(await existe(adminU)).toBe(true);

    // Limpeza do admins (FK pro user que vamos remover no afterAll).
    await a.from("admins").delete().eq("usuario_id", adminU);
  });
});
