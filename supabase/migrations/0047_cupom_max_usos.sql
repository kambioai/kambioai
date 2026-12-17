-- 0047 — Limite de usos do cupom (quantidade).
--
-- O admin pode dizer quantas assinaturas podem usar um cupom (ex.: "TESTAR"
-- vale para 30 oficinas). Esgotado o total, o Stripe invalida o promotion code
-- sozinho (max_redemptions) e o próximo cliente não consegue mais aplicá-lo.
--
-- `max_usos` null = ILIMITADO (comportamento de hoje — vários clientes podem
-- usar). A contagem real de usos continua em `usos` (incrementado pelo webhook);
-- este campo é só o teto que o admin definiu, para a tela mostrar "usados / total".
--
-- Aditiva e segura. `cupons` é só service role (admin) — sem RLS para authenticated.

alter table cupons
  add column if not exists max_usos int;

-- Teto coerente quando informado (null segue valendo = ilimitado).
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cupons_max_usos_check'
  ) then
    alter table cupons
      add constraint cupons_max_usos_check
      check (max_usos is null or max_usos >= 1);
  end if;
end $$;
