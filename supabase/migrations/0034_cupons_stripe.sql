-- 0034_cupons_stripe.sql — PLAN-6 Fase 7 (cupons de verdade no Stripe).
--
-- Até aqui `cupons` era só uma lista no admin (o botão "Novo cupom" não fazia
-- nada). Agora criar um cupom no admin cria o coupon + promotion code no Stripe,
-- o cliente digita o código no checkout, e `usos` passa a refletir o uso real
-- (incrementado pelo webhook).
--
-- Colunas novas (aditivas, seguras):
--   stripe_coupon_id / stripe_promo_id — ligam a linha ao Stripe.
--   valor_centavos                     — desconto FIXO em centavos (alternativa
--                                        ao `percentual`; usa-se um OU outro).
--   duracao                            — por quanto tempo o desconto vale:
--                                        'once' (só a 1ª fatura / primeiro mês),
--                                        'repeating' (N meses = `meses`),
--                                        'forever' (sempre). Default 'once'.
--
-- `percentual`, `meses` e `validade` já existiam (migração 0014). `meses` passa
-- a ser o `duration_in_months` do Stripe quando `duracao = 'repeating'`.
--
-- A tabela `cupons` só é escrita/lida pela service role (código admin) — os
-- grants da 0014 já cobrem; não há RLS para `authenticated` (cupom é coisa de
-- admin). Por isso não criamos policy aqui.

alter table cupons
  add column if not exists stripe_coupon_id text,
  add column if not exists stripe_promo_id text,
  add column if not exists valor_centavos int,
  add column if not exists duracao text not null default 'once';

-- Só os três valores aceitos (espelha o enum do Stripe).
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cupons_duracao_check'
  ) then
    alter table cupons
      add constraint cupons_duracao_check
      check (duracao in ('once', 'repeating', 'forever'));
  end if;
end $$;

-- Incremento ATÔMICO de `usos` (chamado pelo webhook quando um cupom é usado no
-- checkout). SECURITY DEFINER: roda como dono, mas a tabela já é só-admin e a
-- função só soma 1 numa linha achada pelo promo id do Stripe — sem dado de
-- entrada perigoso. Idempotência fica a cargo do Stripe (uma entrega por sessão).
create or replace function incrementar_uso_cupom(p_promo text)
returns void
language sql
security definer
set search_path = public
as $$
  update cupons set usos = usos + 1 where stripe_promo_id = p_promo;
$$;

-- Só a service role (código admin/webhook) executa.
revoke all on function incrementar_uso_cupom(text) from public;
grant execute on function incrementar_uso_cupom(text) to service_role;
