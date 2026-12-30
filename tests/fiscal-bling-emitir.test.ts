import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Emissão da NFC-e com a Bling e o banco simulados: uma OS nunca gera duas notas
// e "emitida" só aparece com a SEFAZ autorizando.
const banco = vi.hoisted(() => ({
  eventos: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/fiscal/bling/oauth", () => ({
  tokenBlingValido: async () => "token",
}));
vi.mock("@/lib/supabase/service", () => ({
  criarClienteServico: () => ({
    from: () => {
      const filtros: [string, unknown][] = [];
      const achar = () =>
        [...banco.eventos]
          .reverse()
          .filter((e) => filtros.every(([c, v]) => e[c] === v));
      const q = {
        select: () => q,
        order: () => q,
        limit: () => q,
        eq: (c: string, v: unknown) => {
          filtros.push([c, v]);
          return q;
        },
        maybeSingle: async () => ({ data: achar()[0] ?? null, error: null }),
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve({ data: achar(), error: null }).then(ok),
        insert: async (linha: Record<string, unknown>) => {
          banco.eventos.push(linha);
          return { error: null };
        },
      };
      return q;
    },
  }),
}));

import { despacharBling } from "@/lib/fiscal/bling/emitir";
import { destinoDaNota } from "@/lib/fiscal/bling/situacao";
import { montarPayloadFiscal } from "@/lib/fiscal/payload";

const payload = montarPayloadFiscal({
  emitente: {
    nome: "Oficina",
    cnpj: null,
    inscricaoEstadual: null,
    inscricaoMunicipal: null,
    regimeTributario: null,
    endereco: null,
  },
  os: {
    id: "os-1",
    placa: null,
    marca: null,
    modelo: null,
    ano: null,
    km: null,
    dataIso: "2026-12-30T20:55:00.000Z",
  },
  cliente: null,
  pagamento: { forma: "pix", parcelas: null },
  itens: [
    { descricao: "Disco", tipo: "produto", quantidade: 1, precoUnitarioCentavos: 20000, codigo: "1" },
  ],
});

let situacao = 1;
let envio: { status: number; situacao: number };
let chamadas: string[] = [];

beforeEach(() => {
  banco.eventos = [];
  chamadas = [];
  situacao = 1;
  envio = { status: 200, situacao: 5 };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { method: string }) => {
      const caminho = new URL(url).pathname.replace("/Api/v3", "");
      chamadas.push(`${init.method} ${caminho}`);
      if (caminho === "/formas-pagamentos") return new Response("{}", { status: 403 });
      if (caminho.endsWith("/enviar")) {
        situacao = envio.situacao;
        return new Response("{}", { status: envio.status });
      }
      return Response.json({
        data: { id: 10, numero: "000001", serie: "1", chaveAcesso: "CH", situacao },
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const criacoes = () => chamadas.filter((c) => c === "POST /nfce").length;

describe("despacharBling", () => {
  it("autorizada → confirmado, mesmo sem permissão de formas de pagamento", async () => {
    expect((await despacharBling("e", "os-1", payload)).ok).toBe(true);
    expect(banco.eventos.at(-1)).toMatchObject({
      status: "confirmado",
      numero_nota: "000001",
      chave_acesso: "CH",
    });
  });

  it("envio recusado e tentado de novo → corrige a MESMA nota", async () => {
    envio = { status: 400, situacao: 1 };
    expect((await despacharBling("e", "os-1", payload)).ok).toBe(false);
    envio = { status: 200, situacao: 5 };
    expect((await despacharBling("e", "os-1", payload)).ok).toBe(true);
    expect(criacoes()).toBe(1);
    expect(chamadas).toContain("PUT /nfce/10");
  });

  it("em processamento → não diz emitida e a nova tentativa só consulta", async () => {
    envio = { status: 200, situacao: 8 };
    await despacharBling("e", "os-1", payload);
    expect(banco.eventos.at(-1)).toMatchObject({ status: "enviado", numero_nota: null });
    situacao = 5;
    await despacharBling("e", "os-1", payload);
    expect(banco.eventos.at(-1)?.status).toBe("confirmado");
    expect(criacoes()).toBe(1);
    expect(chamadas.filter((c) => c.endsWith("/enviar"))).toHaveLength(1);
  });

  it("rejeitada pela SEFAZ → erro, mesmo com o envio respondendo 200", async () => {
    envio = { status: 200, situacao: 4 };
    expect((await despacharBling("e", "os-1", payload)).ok).toBe(false);
    expect(banco.eventos.at(-1)?.status).toBe("erro");
  });
});

describe("destinoDaNota", () => {
  it("situação desconhecida nunca vira autorizada", () => {
    expect(destinoDaNota(null)).toBe("processando");
    expect(destinoDaNota(99)).toBe("processando");
    expect(destinoDaNota(6)).toBe("autorizada");
  });
});
