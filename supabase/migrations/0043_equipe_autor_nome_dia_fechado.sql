-- 0043 — Correções pós go-live (manutenção da tela Equipe).
--
-- (1) AUTOR PRESERVADO: o nome de quem registrou a OS passa a morar na própria
--     linha (`ordens_servico.autor_nome`), além do `autor_id`. Assim, quando o
--     patrão/gerente EXCLUI a conta de um funcionário ou gerente, a OS continua
--     mostrando "Registrado por <nome>" pra sempre — o `autor_id` vira nulo (FK
--     ON DELETE SET NULL, as OS NUNCA são apagadas), mas o nome fica gravado.
--
-- (2) DIA FECHADO x EXCLUSÃO: excluir um login dispara o SET NULL do `autor_id`
--     nas OS dele (um UPDATE). Se alguma OS for de um dia já fechado, o trigger
--     `bloquear_dia_fechado` abortava a exclusão inteira ("Database error
--     deleting user"), porque a operação roda SEM usuário logado (service role /
--     cascade de FK) e o trigger achava que era "funcionário mexendo em dia
--     fechado". Agora operações de sistema (auth.uid() nulo) passam direto; a
--     barreira continua valendo pra MEMBRO autenticado.
--
-- Idempotente de propósito (add if not exists / create or replace / drop+create),
-- pra ser seguro reaplicar via CLI.

-- ===== (2) primeiro: destrava o trigger (o backfill abaixo atualiza OS de dias
-- fechados; sem esta correção, o próprio backfill seria bloqueado). ============
create or replace function public.bloquear_dia_fechado()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  dia date;
begin
  -- Sem usuário logado = operação de sistema (service role, ou o cascade de FK
  -- que nulifica autor_id ao excluir um login). Não é edição de funcionário:
  -- deixa passar. A barreira vale pra membro autenticado (auth.uid() não nulo).
  if auth.uid() is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  dia := (old.criado_em at time zone 'America/Sao_Paulo')::date;
  if exists (
    select 1 from fechamentos f
    where f.empresa_id = old.empresa_id and f.data = dia
  ) and not e_patrao(old.empresa_id) then
    raise exception 'Dia % já fechado: só o patrão pode alterar este lançamento.', dia
      using errcode = 'check_violation';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

-- ===== (1) coluna do nome do autor ===========================================
alter table public.ordens_servico add column if not exists autor_nome text;

-- Preenche as OS já existentes com o nome atual do membro autor. Desliga os
-- gatilhos de auditoria/atualizado_em durante o backfill pra não poluir o
-- Histórico com "edições" falsas nem bagunçar o atualizado_em (dia_fechado já
-- foi corrigido acima, então não bloqueia). Rola numa transação só; se falhar,
-- o disable é desfeito junto.
alter table public.ordens_servico disable trigger trg_auditoria_os;
alter table public.ordens_servico disable trigger trg_os_atualizado;

update public.ordens_servico o
set autor_nome = m.nome
from public.membros m
where m.usuario_id = o.autor_id
  and m.empresa_id = o.empresa_id
  and o.autor_nome is null
  and m.nome is not null;

alter table public.ordens_servico enable trigger trg_auditoria_os;
alter table public.ordens_servico enable trigger trg_os_atualizado;

-- Daqui pra frente, toda OS nova grava o nome do autor no INSERT (qualquer
-- caminho: registrar_os, venda de balcão, etc.). Fica imutável — excluir a conta
-- depois não apaga o nome.
create or replace function public.preencher_autor_nome()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.autor_nome is null and new.autor_id is not null then
    select nome into new.autor_nome
    from membros
    where usuario_id = new.autor_id and empresa_id = new.empresa_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_autor_nome_os on public.ordens_servico;
create trigger trg_autor_nome_os
  before insert on public.ordens_servico
  for each row execute function public.preencher_autor_nome();

-- ===== A view do funcionário passa a expor autor_nome ========================
-- (não é dado financeiro — pode aparecer pro funcionário; coluna no FIM da lista
-- pra o CREATE OR REPLACE aceitar). Mantém security_invoker = false de propósito
-- (a view roda como dono e refaz o isolamento por empresa no WHERE).
create or replace view vw_ordens_funcionario
with (security_invoker = false) as
  select
    id, veiculo_id, cliente_id, status, forma_pagamento, parcelas,
    autor_id, origem, empresa_id, criado_em, atualizado_em, autor_nome
  from ordens_servico
  where empresa_id in (select empresas_do_usuario());
grant select on vw_ordens_funcionario to authenticated;
