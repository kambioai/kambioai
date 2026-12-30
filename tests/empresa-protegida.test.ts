import { afterAll, describe, expect, it } from "vitest";

import { admin, criarEmpresaComUsuario, limpar, temSupabase } from "./apoio-supabase";

// Migração 0054: o patrão edita o cadastro, mas nunca plano, assinatura ou isenção
// — nem chamando a API do Supabase direto, por fora das telas.
const d = temSupabase ? describe : describe.skip;

d("campos de cobrança da empresa são só do servidor", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];
  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("patrão não vira isento, não muda plano/status nem cria oficina por fora", async () => {
    const e = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Protegida",
      email: `prot_${Date.now()}@teste.kambio`,
      papel: "patrao", nomeItem: "Pastilha", custo: 1, preco: 2,
    });
    empresas.push(e.empresaId);
    usuarios.push(e.userId);
    const ler = async () =>
      (await admin().from("empresas").select("*").eq("id", e.empresaId).single()).data;
    const antes = await ler();

    for (const campo of [
      { isento: true }, { plano: "pro" }, { status_assinatura: "ativa" },
      { inadimplente_desde: null }, { cancelada_em: null },
      { stripe_customer_id: "cus_x" }, { stripe_subscription_id: "sub_x" },
      { nome: "Junto", isento: true },
    ]) {
      const r = await e.sb.from("empresas").update(campo).eq("id", e.empresaId);
      expect(r.error?.code, JSON.stringify(campo)).toBe("42501");
    }
    expect(await ler()).toEqual(antes);

    const nova = await e.sb.from("empresas").insert({ nome: "Por fora", segmento: "mecanica", isento: true });
    expect(nova.error?.code).toBe("42501");

    // O que as telas usam continua funcionando.
    const ok = await e.sb
      .from("empresas")
      .update({ nome: "Nome novo", cidade: "Rio Preto", sku_ativo: true, onboarding_completo: true, garantia_dias: 90 })
      .eq("id", e.empresaId);
    expect(ok.error).toBeNull();
    expect((await ler())?.nome).toBe("Nome novo");
  });
});
