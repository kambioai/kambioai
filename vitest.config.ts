import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // JSX com runtime automático (igual ao Next) — pra testar componentes .tsx
  // (ex.: o documento do PDF) sem precisar importar React.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 30_000,
    // A limpeza (afterAll) apaga empresas/usuários no banco real: se estourar o
    // tempo, sobra lixo de teste em produção.
    hookTimeout: 30_000,
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // `server-only` é um shim do Next; no vitest (node) vira um módulo vazio.
      "server-only": fileURLToPath(
        new URL("./tests/stubs/server-only.ts", import.meta.url),
      ),
    },
  },
});
