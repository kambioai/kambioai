import { afterAll, describe, expect, it } from "vitest";

import {
  admin,
  criarEmpresaComUsuario,
  criarUsuarioLogado,
  limpar,
  temSupabase,
} from "./apoio-supabase";
import type { Database } from "@/types/supabase";

// Linha do histórico (tipo gerado), para o cliente de teste (sem generic) não
// cair em `any` implícito no callback do `.find`.
type LinhaHist = Database["public"]["Functions"]["historico_os"]["Returns"][number];

// PLAN-5 Fase 5 — histórico de edições de OS no Pátio (RPC `historico_os`).
// A regra mais sensível: o FUNCIONÁRIO vê o histórico SEM dinheiro (valor/custo
// = null) e só a própria empresa. O PATRÃO vê valor e custo. Testado no banco.
const d = temSupabase ? describe : describe.skip;

d("Histórico de edições (historico_os)", () => {
  const empresas: string[] = [];
  const usuarios: string[] = [];

  afterAll(async () => {
    await limpar(empresas, usuarios);
  });

  it("patrão vê valor/custo; funcionário sem dinheiro; outra empresa não vê", async () => {
    const ts = Date.now();
    const a = admin();

    const patrao = await criarEmpresaComUsuario({
      nomeEmpresa: "Oficina Histórico",
      email: `hist_p_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(patrao.empresaId);
    usuarios.push(patrao.userId);

    // Funcionário na MESMA empresa.
    const func = await criarUsuarioLogado(`hist_f_${ts}@teste.kambio`);
    usuarios.push(func.id);
    const { error: eMem } = await a.from("membros").insert({
      usuario_id: func.id,
      empresa_id: patrao.empresaId,
      papel: "funcionario",
      ativo: true,
    });
    expect(eMem).toBeNull();

    // OS inserida via service role → dispara o trigger de auditoria (INSERT).
    const { data: os, error: eOs } = await a
      .from("ordens_servico")
      .insert({
        empresa_id: patrao.empresaId,
        status: "entregue",
        total: 35000,
        custo_total: 12000,
        taxa: 500,
      })
      .select("id")
      .single();
    expect(eOs).toBeNull();
    const osId = os?.id ?? "";
    expect(osId).not.toBe("");

    // Patrão: vê a edição COM valor e custo.
    const { data: hp, error: eHp } = await patrao.sb.rpc("historico_os");
    expect(eHp).toBeNull();
    const linhaP = (hp ?? []).find((r: LinhaHist) => r.registro_id === osId);
    expect(linhaP).toBeTruthy();
    expect(linhaP?.acao).toBe("criada");
    expect(linhaP?.total_depois).toBe(35000);
    expect(linhaP?.custo_depois).toBe(12000);

    // Funcionário: vê a MESMA edição, mas SEM dinheiro (null).
    const { data: hf, error: eHf } = await func.sb.rpc("historico_os");
    expect(eHf).toBeNull();
    const linhaF = (hf ?? []).find((r: LinhaHist) => r.registro_id === osId);
    expect(linhaF).toBeTruthy();
    expect(linhaF?.total_depois).toBeNull();
    expect(linhaF?.custo_depois).toBeNull();

    // Isolamento: patrão de OUTRA empresa não enxerga essa OS.
    const outro = await criarEmpresaComUsuario({
      nomeEmpresa: "Outra Oficina",
      email: `hist_o_${ts}@teste.kambio`,
      papel: "patrao",
      nomeItem: "Item",
      custo: 1000,
      preco: 2000,
    });
    empresas.push(outro.empresaId);
    usuarios.push(outro.userId);
    const { data: ho } = await outro.sb.rpc("historico_os");
    expect((ho ?? []).some((r: LinhaHist) => r.registro_id === osId)).toBe(false);
  });
});
