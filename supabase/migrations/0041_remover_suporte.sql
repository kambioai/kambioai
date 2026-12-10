-- PLAN-7 Fase 7 — Remover Suporte por completo.
--
-- O suporte do Kambio passa a ser 100% pelo WhatsApp (card "Falar com suporte"
-- na Conta — PLAN-6 Fase 3). Com isso saem:
--   * a seção "Suporte" (chamados) do admin → tabela `chamados`;
--   * o "Modo suporte" (acesso só-leitura registrado) → tabela `suporte_acessos`.
--
-- O admin deixa de acessar dados pessoais da oficina (LGPD). Nenhuma outra
-- tabela referencia estas duas (as FKs eram só delas → empresas/admins).

drop table if exists public.chamados;
drop table if exists public.suporte_acessos;
