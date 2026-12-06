import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  criarUsuarioLogado,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-5 Fase 4 — editar o cadastro da empresa.
// Garante a barreira de banco (RLS `empresas_update` = e_patrao): o PATRÃO edita;
// o FUNCIONÁRIO da mesma empresa NÃO consegue (a linha nem é afetada).
const d = temSupabase ? describe : describe.skip;

d("Editar empresa (RLS só-patrão)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("patrão edita; funcionário não", async () => {
    const ts = Date.now();
    const a = admin();

    const patrao = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Editar",
      email: `edit_p_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(patrao.empresaId);
    usuarios.push(patrao.userId);

    // Funcionário na MESMA empresa.
    const func = await criarUsuarioLogado(`edit_f_${ts}@teste.kambio`);
    usuarios.push(func.id);
    const { error: eMem } = await a.from("membros").insert({
      usuario_id: func.id,
      empresa_id: patrao.empresaId,
      papel: "funcionario",
      ativo: true,
    });
    expect(eMem).toBeNull();

    // Patrão edita → muda de verdade.
    const { error: ePatrao } = await patrao.sb
      .from("empresas")
      .update({ nome: "Nome do Patrão", cidade: "Goiânia" })
      .eq("id", patrao.empresaId);
    expect(ePatrao).toBeNull();

    const { data: depois1 } = await a
      .from("empresas")
      .select("nome, cidade")
      .eq("id", patrao.empresaId)
      .single();
    expect(depois1?.nome).toBe("Nome do Patrão");
    expect(depois1?.cidade).toBe("Goiânia");

    // A edição entra na auditoria (migração 0028, trigger trg_auditoria_empresas):
    // uma linha tabela='empresas', com o valor novo e o autor = patrão.
    const { data: aud } = await a
      .from("auditoria")
      .select("registro_id, depois, autor_id")
      .eq("empresa_id", patrao.empresaId)
      .eq("tabela", "empresas")
      .order("data", { ascending: false })
      .limit(1);
    expect(aud?.length).toBe(1);
    expect(aud?.[0]?.registro_id).toBe(patrao.empresaId);
    expect(aud?.[0]?.depois?.nome).toBe("Nome do Patrão");
    expect(aud?.[0]?.autor_id).toBe(patrao.userId);

    // Funcionário tenta editar → RLS bloqueia (0 linhas, sem erro) → nada muda.
    await func.sb
      .from("empresas")
      .update({ nome: "Alterado pelo Funcionário" })
      .eq("id", patrao.empresaId);

    const { data: depois2 } = await a
      .from("empresas")
      .select("nome")
      .eq("id", patrao.empresaId)
      .single();
    expect(depois2?.nome).toBe("Nome do Patrão");
  });
});
