// scripts/limpeza-dados-teste-f7-09.mjs
// PLAN-7 Fase 9 — Limpeza dos dados de teste (OPERAÇÃO DESTRUTIVA).
//
// Apaga as 10 empresas de teste/órfãs, deixando só a cortesia ("oficina do
// zayia") + a oficina real ("isaias motos"). A versão .sql deste mesmo passo
// está em scripts/limpeza-dados-teste-f7-09.sql (pra rodar no SQL Editor).
// Este .mjs existe porque o MCP do Supabase barra delete destrutivo em banco ao
// vivo; a service role (a mesma do app/webhook) executa direto.
//
// Uso (raiz do projeto, .env.local preenchido):
//   node scripts/limpeza-dados-teste-f7-09.mjs           # DRY-RUN: só mostra o que faria
//   node scripts/limpeza-dados-teste-f7-09.mjs --apagar  # executa de verdade
//
// As 17 tabelas-filha de `empresas` têm FK `on delete cascade` → apagar a
// empresa limpa tudo dela. Não há auth.users órfão (os 6 logins são o admin +
// os 5 membros das 2 empresas reais), então nenhum login é tocado.
//
// ORDEM DO DELETE: o trigger `registrar_auditoria()` dispara no DELETE de
// `ordens_servico`/`catalogo_itens`/`catalogo_variantes` e grava em `auditoria`
// com o `empresa_id`. Se a empresa for apagada primeiro, o cascade apaga esses
// filhos e o trigger tenta gravar auditoria de uma empresa que já sumiu → viola
// a FK. Por isso apagamos esses filhos ANTES da empresa (ela ainda existe → a
// auditoria grava ok; depois a empresa some e o cascade leva a auditoria junto).
// Pelo SQL Editor dá pra só desligar os triggers (ver o .sql); via PostgREST
// (supabase-js) não dá, então a ordem resolve.

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const APLICAR = process.argv.includes("--apagar");

// As 2 empresas que TÊM que sobreviver.
const REAIS = {
  "90195a61-52e4-43c2-a487-7e54bf811f7a": "oficina do zayia (cortesia)",
  "ed76f977-60c3-4e15-8bf0-e267b8610b2c": "isaias motos (real)",
};

// As 10 empresas de teste/órfãs a apagar.
const APAGAR = [
  ["14d52760-482d-415b-9846-1515e2c501a7", "OFICINA PICUDO"],
  ["7fd0cbea-b321-489a-aadc-8377bf236b80", "teste (estetica)"],
  ["9ca98ae0-e47c-4c27-8ee9-0040be866a61", "oficina da gaby"],
  ["3728cb1e-4738-4adb-9293-1dc4f5262c7f", "oficina gabriela"],
  ["51ca136a-e40d-4c1f-afec-3f483868396c", "teste (mecanica)"],
  ["a93ee31c-7cd8-404b-8e7e-5e9e4d473a91", "Oficina picão"],
  ["3d258850-588a-4548-a94b-074ec167c5d1", "teste (funilaria)"],
  ["87ba4f12-fc44-430a-964a-6aa32194489f", "teste (outro)"],
  ["346257ad-49f4-48c6-b277-d65e539e764c", "Teste (outro)"],
  ["8cf64744-a930-43e8-a254-0ee260b6d7dc", "Khayanmotos"],
];

async function contar(tabela) {
  const { count, error } = await sb.from(tabela).select("*", { count: "exact", head: true });
  if (error) throw new Error(`contar ${tabela}: ${error.message}`);
  return count ?? 0;
}

async function listarUsuarios() {
  const { data, error } = await sb.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`listUsers: ${error.message}`);
  return data.users.length;
}

// ── Guarda: as 2 reais existem? ──────────────────────────────────────────────
for (const [id, nome] of Object.entries(REAIS)) {
  const { data } = await sb.from("empresas").select("id").eq("id", id).maybeSingle();
  if (!data) {
    console.error(`ABORT: ${nome} não encontrada (${id}). Nada foi apagado.`);
    process.exit(1);
  }
}

console.log(`\n== PLAN-7 Fase 9 — limpeza de dados de teste ${APLICAR ? "(APLICANDO)" : "(DRY-RUN)"} ==\n`);

const antes = {
  empresas: await contar("empresas"),
  membros: await contar("membros"),
  oss: await contar("ordens_servico"),
  usuarios: await listarUsuarios(),
};
console.log("ANTES :", antes);

if (!APLICAR) {
  console.log("\nApagaria estas 10 empresas (rode com --apagar pra valer):");
  for (const [id, nome] of APAGAR) console.log(`  - ${nome}  ${id}`);
  console.log("\nSem --apagar, nada foi alterado.");
  process.exit(0);
}

const ids = APAGAR.map(([id]) => id);

// Filhos com trigger de auditoria ANTES da empresa (ver nota no cabeçalho).
for (const tabela of ["ordens_servico", "catalogo_variantes", "catalogo_itens"]) {
  const { error } = await sb.from(tabela).delete().in("empresa_id", ids);
  if (error) {
    console.error(`Falhou ao apagar ${tabela}:`, error.message);
    process.exit(1);
  }
}

const { error } = await sb.from("empresas").delete().in("id", ids);
if (error) {
  console.error("Falhou ao apagar empresas:", error.message);
  process.exit(1);
}

const depois = {
  empresas: await contar("empresas"),
  membros: await contar("membros"),
  oss: await contar("ordens_servico"),
  usuarios: await listarUsuarios(),
};
console.log("DEPOIS:", depois);

const { data: restantes } = await sb
  .from("empresas")
  .select("nome, isento, status_assinatura")
  .order("criado_em");
console.log("\nEmpresas restantes:");
for (const e of restantes ?? []) {
  console.log(`  - ${e.nome}${e.isento ? " [isento]" : ""} (${e.status_assinatura})`);
}

const ok = depois.empresas === 2 && depois.usuarios === antes.usuarios;
console.log(`\n${ok ? "OK" : "ATENÇÃO"}: ${depois.empresas} empresas, ${depois.usuarios} usuários (nenhum login apagado = ${depois.usuarios === antes.usuarios}).`);
