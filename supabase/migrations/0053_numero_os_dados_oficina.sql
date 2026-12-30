-- 0053 — PLAN-11 Fase 2: número da OS, data de entrega e dados da oficina.
--
--   (1) ordens_servico.numero — sequência PRÓPRIA de cada oficina (1, 2, 3…), sem
--       reaproveitar número de OS apagada;
--   (2) ordens_servico.entregue_em — quando virou "entregue". Nas OS antigas fica
--       nulo: a data real não é conhecida e não inventamos;
--   (3) empresas: telefone, garantia e validade do orçamento (saem no PDF);
--   (4) auditoria do cadastro cobre os campos novos;
--   (5) a view do funcionário ganha as duas colunas (não são dinheiro).
--
-- Compatível com o app antigo e segura pra rodar de novo.

begin;

-- ===== (1) e (2) Colunas e contador =====
alter table public.ordens_servico add column if not exists numero integer;
alter table public.ordens_servico add column if not exists entregue_em timestamptz;

-- Último número dado em cada oficina. Só o trigger mexe aqui.
create table if not exists public.os_contadores (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  ultimo integer not null default 0
);
alter table public.os_contadores enable row level security;
revoke all on public.os_contadores from anon, authenticated;
grant select, insert, update, delete on public.os_contadores to service_role;

-- OS antigas: numera pela ordem de criação. Com os gatilhos desligados, pra não
-- criar "edições" falsas no Histórico, não mexer no atualizado_em e não esbarrar
-- na trava de dia fechado. Se algo falhar, a transação desfaz tudo.
alter table public.ordens_servico disable trigger trg_auditoria_os;
alter table public.ordens_servico disable trigger trg_os_atualizado;
alter table public.ordens_servico disable trigger trg_dia_fechado_os;

with ordenadas as (
  select o.id,
         coalesce((select max(x.numero) from public.ordens_servico x
                    where x.empresa_id = o.empresa_id), 0)
           + row_number() over (partition by o.empresa_id
                                order by o.criado_em, o.id) as n
    from public.ordens_servico o
   where o.numero is null
)
update public.ordens_servico o
   set numero = ordenadas.n
  from ordenadas
 where ordenadas.id = o.id;

alter table public.ordens_servico enable trigger trg_auditoria_os;
alter table public.ordens_servico enable trigger trg_os_atualizado;
alter table public.ordens_servico enable trigger trg_dia_fechado_os;

insert into public.os_contadores (empresa_id, ultimo)
select empresa_id, max(numero) from public.ordens_servico group by empresa_id
on conflict (empresa_id) do update
  set ultimo = greatest(os_contadores.ultimo, excluded.ultimo);

alter table public.ordens_servico alter column numero set not null;
create unique index if not exists uq_os_numero_por_empresa
  on public.ordens_servico (empresa_id, numero);

comment on column public.ordens_servico.numero is
  'PLAN-11: número da OS dentro da oficina. Dado pelo trigger, nunca muda.';
comment on column public.ordens_servico.entregue_em is
  'PLAN-11: quando virou "entregue". Null = não entregue, ou entregue antes da 0053.';

-- O número e a data são do BANCO: o que vier de fora é ignorado. O UPDATE do
-- contador trava a linha da oficina, então duas OS criadas ao mesmo tempo entram
-- em fila e nunca repetem número.
create or replace function public.numerar_e_datar_os()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into os_contadores as c (empresa_id, ultimo)
    values (new.empresa_id, 1)
    on conflict (empresa_id) do update set ultimo = c.ultimo + 1
    returning c.ultimo into new.numero;

    new.entregue_em := case when new.status = 'entregue' then now() end;
    return new;
  end if;

  new.numero := old.numero;
  if new.status <> 'entregue' then
    new.entregue_em := null;
  elsif old.status <> 'entregue' then
    new.entregue_em := now();
  else
    new.entregue_em := old.entregue_em;
  end if;
  return new;
end;
$$;
revoke all on function public.numerar_e_datar_os() from public, anon, authenticated;

drop trigger if exists trg_numero_os on public.ordens_servico;
create trigger trg_numero_os
  before insert or update on public.ordens_servico
  for each row execute function public.numerar_e_datar_os();

-- ===== (3) Dados da oficina =====
-- CNPJ e endereço já existem em fiscal_config; não são duplicados aqui.
alter table public.empresas add column if not exists telefone text;
alter table public.empresas add column if not exists garantia_dias integer
  check (garantia_dias between 1 and 3650);
alter table public.empresas add column if not exists garantia_texto text;
alter table public.empresas add column if not exists orcamento_validade_dias integer
  check (orcamento_validade_dias between 1 and 365);

-- ===== (4) Auditoria do cadastro =====
create or replace function public.registrar_auditoria_empresa()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nome is distinct from old.nome
     or new.cidade is distinct from old.cidade
     or new.segmento is distinct from old.segmento
     or new.segmento_livre is distinct from old.segmento_livre
     or new.telefone is distinct from old.telefone
     or new.garantia_dias is distinct from old.garantia_dias
     or new.garantia_texto is distinct from old.garantia_texto
     or new.orcamento_validade_dias is distinct from old.orcamento_validade_dias then
    insert into auditoria (tabela, registro_id, antes, depois, autor_id, empresa_id)
    values ('empresas', new.id, to_jsonb(old), to_jsonb(new), auth.uid(), new.id);
  end if;
  return new;
end;
$$;

-- ===== (5) View do funcionário (colunas novas no fim) =====
create or replace view vw_ordens_funcionario
with (security_invoker = false) as
  select
    id, veiculo_id, cliente_id, status, forma_pagamento, parcelas,
    autor_id, origem, empresa_id, criado_em, atualizado_em, autor_nome,
    numero, entregue_em
  from ordens_servico
  where empresa_id in (select empresas_do_usuario());
grant select on vw_ordens_funcionario to authenticated;

commit;
