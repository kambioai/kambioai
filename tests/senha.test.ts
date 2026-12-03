import { describe, expect, it } from "vitest";

import { requisitosSenha, senhaForte } from "@/lib/validacao/senha";

// Senha forte (PLAN-3 Fase 2): 8+ caracteres, 1 maiúscula, 1 número e 1
// caractere especial. Mesma regra no formulário e no servidor.

describe("senhaForte", () => {
  it("aceita uma senha que cumpre todos os requisitos", () => {
    expect(senhaForte("Kambio@2026")).toBe(true);
    expect(senhaForte("Abc!2345")).toBe(true);
  });

  it("recusa senha curta mesmo com os outros requisitos", () => {
    expect(senhaForte("Ab@1")).toBe(false);
  });

  it("recusa sem maiúscula", () => {
    expect(senhaForte("kambio@2026")).toBe(false);
  });

  it("recusa sem número", () => {
    expect(senhaForte("Kambio@senha")).toBe(false);
  });

  it("recusa sem caractere especial", () => {
    expect(senhaForte("Kambio2026")).toBe(false);
  });

  it("letra acentuada NÃO conta como caractere especial", () => {
    // "á" é letra (não símbolo): sem um símbolo de verdade, é fraca.
    expect(senhaForte("Senhaá123")).toBe(false);
    expect(senhaForte("Senhaá12!")).toBe(true);
  });
});

describe("requisitosSenha", () => {
  it("marca cada requisito certo conforme a senha vai sendo digitada", () => {
    const mapa = (s: string) =>
      Object.fromEntries(requisitosSenha(s).map((r) => [r.id, r.ok]));

    expect(mapa("")).toEqual({
      tamanho: false,
      maiuscula: false,
      numero: false,
      especial: false,
    });
    expect(mapa("abcdefgh")).toMatchObject({ tamanho: true, maiuscula: false });
    expect(mapa("Abcdefgh")).toMatchObject({ maiuscula: true, numero: false });
    expect(mapa("Abcdefg1")).toMatchObject({ numero: true, especial: false });
    expect(mapa("Abcdef1!")).toEqual({
      tamanho: true,
      maiuscula: true,
      numero: true,
      especial: true,
    });
  });
});
