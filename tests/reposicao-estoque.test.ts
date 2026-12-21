import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-9 — aviso de reposição automático (migração 0048). Garante no BANCO que
// o trigger cria um lembrete 'reposicao' SÓ no CRUZAMENTO do mínimo (estoque
// passa de acima para no/abaixo), com dedup natural: baixar mais não repete, e
// só volta a avisar depois de repor e cair de novo.
const d = temSupabase ? describe : describe.skip;

async function contarReposicao(empresaId: string): Promise<number> {
  const { data } = await admin()
    .from("lembretes")
    .select("id")
    .eq("empresa_id", empresaId)
    .eq("tipo", "reposicao");
  return (data ?? []).length;
}

d("Aviso de reposição (trigger de estoque)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("cria o lembrete só ao cruzar o mínimo e não repete sem repor", async () => {
    const ts = Date.now();
    const a = admin();
    const p = await criarEmpresaComUsuario({
      nomeEmpresa: `Repo ${ts}`,
      email: `repo_patrao_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Pastilha de freio",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);
    // Nasce com estoque 10, mínimo 2 (helper). Ainda não cruzou nada.
    expect(await contarReposicao(p.empresaId)).toBe(0);

    // 1) Baixa de 10 → 2: CRUZA (10 > 2, 2 <= 2) → 1 lembrete.
    await a.from("catalogo_itens").update({ estoque: 2 }).eq("id", p.itemId);
    expect(await contarReposicao(p.empresaId)).toBe(1);

    // 2) Baixa de 2 → 1: já estava no mínimo (não cruza) → segue 1.
    await a.from("catalogo_itens").update({ estoque: 1 }).eq("id", p.itemId);
    expect(await contarReposicao(p.empresaId)).toBe(1);

    // 3) Repõe 1 → 8: sobe acima do mínimo, não gera aviso → segue 1.
    await a.from("catalogo_itens").update({ estoque: 8 }).eq("id", p.itemId);
    expect(await contarReposicao(p.empresaId)).toBe(1);

    // 4) Cai 8 → 2 de novo: CRUZA outra vez → 2 lembretes.
    await a.from("catalogo_itens").update({ estoque: 2 }).eq("id", p.itemId);
    expect(await contarReposicao(p.empresaId)).toBe(2);

    // O lembrete traz o nome da peça e a quantidade que restou.
    const { data: ult } = await a
      .from("lembretes")
      .select("texto")
      .eq("empresa_id", p.empresaId)
      .eq("tipo", "reposicao")
      .order("criado_em", { ascending: false })
      .limit(1)
      .single();
    expect(ult?.texto).toContain("Pastilha de freio");
    expect(ult?.texto).toContain("resta 2");
  });

  it("não avisa quando o mínimo é 0 (serviço/sem controle)", async () => {
    const ts = Date.now();
    const a = admin();
    const p = await criarEmpresaComUsuario({
      nomeEmpresa: `RepoZero ${ts}`,
      email: `repo_zero_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item sem mínimo",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(p.empresaId);
    usuarios.push(p.userId);

    // Zera o mínimo e baixa o estoque a 0: sem mínimo, não há aviso.
    await a
      .from("catalogo_itens")
      .update({ estoque_minimo: 0, estoque: 0 })
      .eq("id", p.itemId);
    expect(await contarReposicao(p.empresaId)).toBe(0);
  });
});
