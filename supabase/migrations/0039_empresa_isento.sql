-- 0039_empresa_isento.sql — PLAN-7 Fase 3 (conta de cortesia).
-- Marca uma empresa como ISENTA de cobrança: acesso total, pra sempre, sem
-- assinatura no Stripe. Usada pela conta de demonstração do dono (prospecção
-- presencial). Empresa isenta = nível de acesso sempre "completo"; a régua de
-- inadimplência nunca a bloqueia e o webhook do Stripe nunca a rebaixa.
-- Default false: ninguém é isento sem o dono marcar de propósito.

alter table empresas
  add column if not exists isento boolean not null default false;

comment on column empresas.isento is
  'Cortesia: acesso total sem cobrança (sem assinatura no Stripe). Só o admin/dono marca.';
