-- 0017_remove_despesas.sql — PLAN-2 Fase 6 (M2.3, confirmado pelo dono).
-- Remove a feature de despesas: "Contas do mês" (custos_fixos) passa a ser o
-- único lugar de custos. CASCADE remove com a tabela os triggers (auditoria,
-- atualizado_em, dia_fechado), as policies de RLS e o índice.
drop table if exists public.despesas cascade;

-- excluir_empresa não pode mais referenciar a tabela removida.
create or replace function excluir_empresa(p_empresa_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
        select 1 from membros
        where empresa_id = p_empresa_id
          and usuario_id = auth.uid()
          and papel = 'patrao'
          and ativo = true
      )
     and not exists (
        select 1 from admins where usuario_id = auth.uid()
      )
  then
    raise exception 'Sem permissão para excluir esta empresa.';
  end if;

  -- Filhas com trigger de auditoria primeiro (empresa ainda existe).
  delete from ordens_servico where empresa_id = p_empresa_id;  -- cascata os_itens
  delete from catalogo_itens where empresa_id = p_empresa_id;  -- cascata movimentos_estoque
  delete from auditoria      where empresa_id = p_empresa_id;
  delete from empresas where id = p_empresa_id;
end;
$$;

grant execute on function excluir_empresa(uuid) to authenticated;
