import { describe, expect, it } from "vitest";

import { empresaNoPublico, publicoValido } from "@/lib/admin/comunicado";

const moto = { plano: "pro", segmento: "oficina_moto" };
const mecanicaBasico = { plano: "basico", segmento: "mecanica" };
const outro = { plano: "pro", segmento: "outro" };

describe("público do comunicado — validação", () => {
  it("aceita todas/plano/segmento", () => {
    expect(publicoValido("todas")).toBe(true);
    expect(publicoValido("basico")).toBe(true);
    expect(publicoValido("pro")).toBe(true);
    expect(publicoValido("oficina_moto")).toBe(true);
    expect(publicoValido("outro")).toBe(true);
  });

  it("recusa valor desconhecido", () => {
    expect(publicoValido("qualquer")).toBe(false);
    expect(publicoValido("")).toBe(false);
  });
});

describe("empresa recebe comunicado (mesma regra da RLS 0018)", () => {
  it('"todas" alcança qualquer empresa', () => {
    expect(empresaNoPublico("todas", moto)).toBe(true);
    expect(empresaNoPublico("todas", mecanicaBasico)).toBe(true);
  });

  it("por plano filtra só aquele plano", () => {
    expect(empresaNoPublico("pro", moto)).toBe(true);
    expect(empresaNoPublico("pro", mecanicaBasico)).toBe(false);
    expect(empresaNoPublico("basico", mecanicaBasico)).toBe(true);
  });

  it("por segmento filtra só aquele segmento", () => {
    expect(empresaNoPublico("oficina_moto", moto)).toBe(true);
    expect(empresaNoPublico("oficina_moto", mecanicaBasico)).toBe(false);
    expect(empresaNoPublico("outro", outro)).toBe(true);
    expect(empresaNoPublico("outro", moto)).toBe(false);
  });
});
