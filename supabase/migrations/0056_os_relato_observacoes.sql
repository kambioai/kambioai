-- 0056 — PLAN-11 Fase 4: relato do cliente e observações na OS.
--
--   (1) duas colunas de texto, opcionais, que saem no PDF;
--   (2) a view do funcionário ganha as duas (não são dinheiro);
--   (3) RPC pra gravar: gestor em qualquer OS, funcionário só nas próprias. O dia
--       fechado (só o patrão altera) e a auditoria seguem nos triggers.
--
-- Compatível com o app antigo e segura pra rodar de novo.

begin;

-- ===== (1) Colunas =====
alter table public.ordens_servico add column if not exists relato text
  check (char_length(relato) <= 1000);
alter table public.ordens_servico add column if not exists observacoes text
  check (char_length(observacoes) <= 1000);

comment on column public.ordens_servico.relato is
  'PLAN-11: o que o cliente reclamou. Sai no PDF de orçamento e de OS.';
comment on column public.ordens_servico.observacoes is
  'PLAN-11: observações da oficina. O CLIENTE LÊ: sai em todos os PDFs.';

-- ===== (2) View do funcionário (colunas novas no fim) =====
create or replace view public.vw_ordens_funcionario
with (security_invoker = false) as
  select
    id, veiculo_id, cliente_id, status, forma_pagamento, parcelas,
    autor_id, origem, empresa_id, criado_em, atualizado_em, autor_nome,
    numero, entregue_em, relato, observacoes
  from ordens_servico
  where empresa_id in (select empresas_do_usuario());
grant select on public.vw_ordens_funcionario to authenticated;

-- ===== (3) Gravar =====
-- SECURITY DEFINER porque o funcionário não lê a tabela-base, e sem leitura o
-- UPDATE dele não acha a linha (mesmo motivo da 0026).
create or replace function public.salvar_anotacoes_os(
  p_os_id uuid,
  p_relato text,
  p_observacoes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_autor uuid;
  v_relato text := nullif(btrim(p_relato), '');
  v_obs text := nullif(btrim(p_observacoes), '');
begin
  select empresa_id, autor_id into v_empresa, v_autor
    from ordens_servico where id = p_os_id;

  -- Mesma resposta pra "não existe" e "é de outra oficina".
  if v_empresa is null or not e_membro(v_empresa) then
    raise exception 'OS não encontrada.' using errcode = 'no_data_found';
  end if;
  if not e_gestor(v_empresa) and v_autor is distinct from auth.uid() then
    raise exception 'Você só pode editar os seus lançamentos.'
      using errcode = 'insufficient_privilege';
  end if;

  -- Sem mudança não grava, pra não criar "edição" vazia no Histórico.
  update ordens_servico
     set relato = v_relato, observacoes = v_obs
   where id = p_os_id
     and (relato is distinct from v_relato or observacoes is distinct from v_obs);
end;
$$;
revoke all on function public.salvar_anotacoes_os(uuid, text, text) from public, anon;
grant execute on function public.salvar_anotacoes_os(uuid, text, text) to authenticated, service_role;

commit;
