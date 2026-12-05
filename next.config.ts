import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Imagens remotas serão configuradas quando necessário (ex.: Supabase Storage).

  // PLAN-3 Fase 7: o @react-pdf/renderer NÃO pode ser empacotado pelo webpack —
  // ele carrega as fontes padrão (Helvetica) e métricas por conta própria, e o
  // bundling quebrava com "Cannot read properties of undefined (unitsPerEm)".
  // Como pacote externo do servidor, roda direto de node_modules e acha as fontes.
  serverExternalPackages: ["@react-pdf/renderer"],

  // As fontes da marca do PDF (Inter + Space Grotesk, em src/lib/pdf/fontes) são
  // lidas por caminho em runtime — o tracing do Next não as enxerga sozinho.
  // Força incluí-las no bundle da função /api/pdf na Vercel.
  outputFileTracingIncludes: {
    "/api/pdf": ["./src/lib/pdf/fontes/**/*"],
  },

  // Versão do app exposta ao navegador (PWA: botão Baixar app/Atualizar). Na
  // Vercel vira o SHA do commit; local fica "dev". O /api/versao devolve o mesmo
  // valor em runtime — quando sobe um deploy novo, os dois divergem e o botão
  // oferece "Atualizar".
  env: {
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev",
  },

  experimental: {
    // Navegação instantânea durante o uso (PLAN-2 Fase 2 / P4): mantém os
    // segmentos já visitados no Router Cache do cliente por um tempo, então
    // trocar de seção (ou voltar pra uma já aberta) NÃO refaz o request ao
    // servidor — o layout do patrão e as queries do Supabase não re-rodam a
    // cada clique. Mutações chamam router.refresh(), que invalida esse cache,
    // então os dados não ficam presos (no máximo `dynamic` segundos de atraso).
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
};

export default nextConfig;
