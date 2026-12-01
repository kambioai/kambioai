import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Imagens remotas serão configuradas quando necessário (ex.: Supabase Storage).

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
