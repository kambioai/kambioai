-- 0044 — `empresas.cancelada_em`: base da taxa de churn do admin.
--
-- Guarda QUANDO a assinatura foi cancelada. É gravada pelo webhook da Stripe
-- (`customer.subscription.deleted`, e `customer.subscription.updated` com status
-- `canceled`) e LIMPA na reativação (checkout/invoice.paid/subscription ativa).
-- O admin usa isso pra contar cancelamentos do mês e calcular o churn — então o
-- churn reflete só cancelamento REAL confirmado pela Stripe.
--
-- Idempotente (add if not exists), seguro de reaplicar.

alter table public.empresas add column if not exists cancelada_em timestamptz;

comment on column public.empresas.cancelada_em is
  'Quando a assinatura foi cancelada (webhook Stripe). Base da taxa de churn do admin. Fica nula enquanto a assinatura está ativa.';
