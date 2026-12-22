import { afterAll, describe, expect, it } from "vitest";

import { autenticarApiKey } from "@/lib/fiscal/api-auth";
import { cifrar } from "@/lib/fiscal/cripto";
import { gerarApiKey, hashChave } from "@/lib/fiscal/credenciais";

import {
  admin,
  criarEmpresaComUsuario,
  limpar,
  temSupabase,
} from "./apoio-supabase";

// PLAN-9 Fase 7 (fecho) — autenticação da API fiscal por chave + ISOLAMENTO: uma
// API key só autentica como a empresa dona dela, e só com a integração ligada.
// É a barreira que escopa todo o pull/callback (CLAUDE.md §4). Roda contra o banco.
const d = temSupabase ? describe : describe.skip;

function req(headers: Record<string, string>): Request {
  return new Request("https://kambio.test/api/fiscal/v1/pendentes", { headers });
}

/** Liga a integração e grava o hash da chave da empresa (como a tela faz). */
async function ligarIntegracao(empresaId: string): Promise<string> {
  const a = admin();
  const apiKey = gerarApiKey();
  await a
    .from("fiscal_segredos")
    .upsert(
      {
        empresa_id: empresaId,
        api_key_hash: hashChave(apiKey),
        webhook_secret_cifrado: cifrar("segredo-teste"),
      },
      { onConflict: "empresa_id" },
    );
  await a
    .from("fiscal_config")
    .upsert(
      { empresa_id: empresaId, ativo: true, modo: "ambos" },
      { onConflict: "empresa_id" },
    );
  return apiKey;
}

d("autenticarApiKey (API fiscal)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("chave válida autentica como a própria empresa; a de outra nunca", async () => {
    const ts = Date.now();
    const a = await criarEmpresaComUsuario({
      nomeEmpresa: `Fiscal A ${ts}`,
      email: `fiscal_a_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Peça",
      custo: 1000,
      preco: 2000,
    });
    const b = await criarEmpresaComUsuario({
      nomeEmpresa: `Fiscal B ${ts}`,
      email: `fiscal_b_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Peça",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(a.empresaId, b.empresaId);
    usuarios.push(a.userId, b.userId);

    const chaveA = await ligarIntegracao(a.empresaId);
    const chaveB = await ligarIntegracao(b.empresaId);

    // Bearer e x-api-key, cada chave na SUA empresa — nunca na outra.
    const rA = await autenticarApiKey(req({ authorization: `Bearer ${chaveA}` }));
    expect(rA?.empresaId).toBe(a.empresaId);
    expect(rA?.empresaId).not.toBe(b.empresaId);

    const rB = await autenticarApiKey(req({ "x-api-key": chaveB }));
    expect(rB?.empresaId).toBe(b.empresaId);
    expect(rB?.empresaId).not.toBe(a.empresaId);
  });

  it("chave errada ou sem chave → não autentica", async () => {
    expect(await autenticarApiKey(req({ authorization: "Bearer kmb_errada" }))).toBeNull();
    expect(await autenticarApiKey(req({}))).toBeNull();
  });

  it("integração desligada → não autentica mesmo com chave certa", async () => {
    const ts = Date.now();
    const c = await criarEmpresaComUsuario({
      nomeEmpresa: `Fiscal C ${ts}`,
      email: `fiscal_c_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Peça",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(c.empresaId);
    usuarios.push(c.userId);

    const chaveC = await ligarIntegracao(c.empresaId);
    // Desliga a integração (mantém a chave): o pull/callback tem que fechar.
    await admin()
      .from("fiscal_config")
      .update({ ativo: false })
      .eq("empresa_id", c.empresaId);

    expect(
      await autenticarApiKey(req({ authorization: `Bearer ${chaveC}` })),
    ).toBeNull();
  });
});
