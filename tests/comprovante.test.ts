import { describe, expect, it } from "vitest";

import type { OSDocumento } from "@/lib/os/documento";
import { montarComprovante } from "@/lib/pdf/comprovante";

import { hoje, oficina, oficinaVazia, os, peca, servico } from "./apoio-pdf";

// PDF de orçamento, OS e recibo (PLAN-11 Fase 3): SÓ valores de venda.
const montar = (extra: Partial<OSDocumento> = {}, recibo = false, of = oficina) =>
  montarComprovante({ oficina: of, os: { ...os, ...extra }, recibo, hoje });

describe("montarComprovante", () => {
  it("OS: número, entrada, serviços e peças separados com unitário", () => {
    const d = montar({ status: "em_servico", forma: null, entregueEm: null });
    expect(d).toMatchObject({
      tipo: "os", numero: "Nº 0042", nomeArquivo: "os-0042.pdf",
      servicosCentavos: 20000, pecasCentavos: 30000, ajusteCentavos: 0,
      pagamento: null, recebemos: null, assinatura: "Autorizo o serviço",
      garantia: "90 dias a partir da entrega. Não cobre mau uso. Sem prejuízo da garantia prevista em lei.",
    });
    expect(d.datas).toEqual([{ rotulo: "Entrada", valor: "10/12/2026" }]);
    expect(d.pecas[0]).toMatchObject({ codigo: "ONX-12", quantidade: 2, unitarioCentavos: 15000, totalCentavos: 30000 });
    expect(d.servicos).toHaveLength(1);
  });

  it("orçamento: emissão e validade; sem pagamento nem garantia", () => {
    const d = montar({ status: "orcamento", forma: null, entregueEm: null });
    expect(d.datas).toEqual([
      { rotulo: "Emissão", valor: "10/12/2026" },
      { rotulo: "Válido até", valor: "17/12/2026" },
    ]);
    expect(d).toMatchObject({ pagamento: null, garantia: null, assinatura: "Autorizo o serviço", nomeArquivo: "orcamento-0042.pdf" });
  });

  it("recibo: quem pagou, quanto, entrega e fim da garantia", () => {
    const d = montar({}, true);
    expect(d.recebemos?.replace(/\s/g, " ")).toBe("Recebemos de João a quantia de R$ 500,00, referente à OS nº 0042.");
    expect(d.datas.map((x) => x.valor)).toEqual(["10/12/2026", "12/12/2026"]);
    expect(d).toMatchObject({ tipo: "recibo", pagamento: "Crédito 2x", assinatura: "Retirei o veículo", nomeArquivo: "recibo-0042.pdf" });
    expect(d.garantia).toContain("90 dias, até 12/03/2027.");
  });

  it("recibo só com a OS entregue; entrega antiga sem data não é inventada", () => {
    expect(montar({ status: "pronto" }, true).tipo).toBe("os");
    const antiga = montar({ entregueEm: null }, true);
    expect(antiga.datas.map((x) => x.rotulo)).toEqual(["Entrada"]);
    expect(antiga.garantia).toContain("a partir da entrega");
  });

  it("balcão: sem veículo nem cliente", () => {
    const d = montar({ placa: null, cliente: null, itens: [peca] }, true);
    expect(d).toMatchObject({ veiculo: null, cliente: null, assinatura: "Recebi os produtos", servicos: [] });
    expect(d.recebemos).toMatch(/^Recebemos a quantia/);
    expect(d.datas).toEqual([{ rotulo: "Data", valor: "10/12/2026" }]);
  });

  it("da voz, sem salvar: sem número e com a data de hoje", () => {
    const d = montar({ numero: null, criadoEm: null, entregueEm: null, status: "em_servico" });
    expect(d).toMatchObject({ numero: null, nomeArquivo: "os.pdf" });
    expect(d.datas[0]?.valor).toBe("30/12/2026");
  });

  it("campo vazio some, e a UF não se repete", () => {
    const d = montar({ cliente: { nome: "Ana", documento: null, telefone: null }, ano: null, km: null }, false, oficinaVazia);
    expect(d.oficina.linhas).toEqual([]);
    expect(d.cliente?.linhas).toEqual([]);
    expect(d.veiculo?.linhas).toEqual(["Honda CG 160"]);
    expect(d.garantia).toBeNull();
    expect(JSON.stringify(d)).not.toMatch(/undefined|—/);

    expect(montar().oficina.linhas).toEqual([
      "(17) 93618-9694 · CNPJ 12.345.678/0001-90",
      "Rua das Oficinas, 100 · Centro · Rio Preto/SP · CEP 15010-000",
    ]);
    expect(montar({}, false, { ...oficinaVazia, cidade: "Rio Preto - SP", uf: "SP" }).oficina.linhas).toEqual(["Rio Preto - SP"]);
  });

  it("relato sai no orçamento e na OS; observações saem em todos", () => {
    const texto = { relato: "Barulho ao frear", observacoes: "Pneu gasto" };
    for (const status of ["orcamento", "pronto"] as const) {
      expect(montar({ ...texto, status })).toMatchObject(texto);
    }
    expect(montar(texto, true)).toMatchObject({ relato: null, observacoes: "Pneu gasto" });
  });

  it("total combinado vira ajuste; avulso a definir fica nas peças", () => {
    const d = montar({ itens: [servico, { ...peca, tipo: null }], totalCentavos: 45000 });
    expect(d).toMatchObject({ ajusteCentavos: -5000, pecasCentavos: 30000, totalCentavos: 45000 });
  });

  it("nunca leva custo, taxa ou lucro, mesmo que venham na entrada", () => {
    const sujo = { ...peca, custoCentavos: 654321, lucro: 987789 };
    expect(JSON.stringify(montar({ itens: [sujo] })).toLowerCase()).not.toMatch(/custo|taxa|lucro|654321|987789/);
  });
});
