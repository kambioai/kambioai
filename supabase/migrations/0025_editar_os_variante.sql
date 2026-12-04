-- PLAN-4 Fase 2b: editar OS/orçamento com variante (peça por carro/ano).
-- (1) a view do funcionário passa a trazer variante_id (dado de venda, não é
--     dinheiro — serve pra mostrar a peça e preservá-la na edição);
-- (2) atualizar_os passa a estornar/baixar o estoque na VARIANTE certa e a
--     guardar variante_id, igual ao registrar_os (0024). Com SKU desligado,
--     variante_id vem null e tudo se comporta como antes.

-- (1) view do funcionário com variante_id (coluna nova no fim — compatível).
create or replace view vw_os_itens_funcionario
with (security_invoker = false) as
  select
    id, os_id, item_id, descricao, quantidade, preco, empresa_id, criado_em,
    variante_id
  from os_itens
  where empresa_id in (select empresas_do_usuario());
grant select on vw_os_itens_funcionario to authenticated;

-- (2) atualizar_os com variante.
create or replace function public.atualizar_os(
  p_os_id uuid,
  p_empresa_id uuid,
  p_veiculo_id uuid,
  p_cliente_id uuid,
  p_status status_os,
  p_total bigint,
  p_custo_total bigint,
  p_taxa bigint,
  p_forma_pagamento forma_pagamento,
  p_parcelas int,
  p_itens jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item jsonb;
  v_item_id uuid;
  v_var_id uuid;
  v_qtd int;
  v_tipo tipo_item;
  v_old record;
begin
  if not e_membro(p_empresa_id) then
    raise exception 'Sem acesso a esta empresa.'
      using errcode = 'insufficient_privilege';
  end if;

  if not exists (
    select 1 from ordens_servico
    where id = p_os_id and empresa_id = p_empresa_id
  ) then
    raise exception 'OS não encontrada.' using errcode = 'no_data_found';
  end if;

  if not e_patrao(p_empresa_id)
     and (select autor_id from ordens_servico where id = p_os_id)
         is distinct from auth.uid() then
    raise exception 'Você só pode editar os seus lançamentos.'
      using errcode = 'insufficient_privilege';
  end if;

  -- 1) Estorna o estoque dos itens atuais (na variante, se houver; senão no item).
  for v_old in
    select oi.item_id, oi.variante_id, oi.quantidade, ci.tipo as item_tipo
    from os_itens oi
    left join catalogo_itens ci on ci.id = oi.item_id
    where oi.os_id = p_os_id
  loop
    if v_old.variante_id is not null then
      update catalogo_variantes set estoque = estoque + v_old.quantidade
      where id = v_old.variante_id;
      if v_old.item_id is not null then
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_old.item_id, v_old.quantidade, 'ajuste', auth.uid(), p_empresa_id);
      end if;
    elsif v_old.item_id is not null and v_old.item_tipo = 'produto' then
      update catalogo_itens set estoque = estoque + v_old.quantidade
      where id = v_old.item_id;
      insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
      values (v_old.item_id, v_old.quantidade, 'ajuste', auth.uid(), p_empresa_id);
    end if;
  end loop;

  -- 2) Remove os itens atuais.
  delete from os_itens where os_id = p_os_id;

  -- 3) Atualiza a OS (dispara triggers de dia-fechado e auditoria).
  update ordens_servico set
    veiculo_id = p_veiculo_id,
    cliente_id = p_cliente_id,
    status = p_status,
    total = p_total,
    custo_total = p_custo_total,
    taxa = p_taxa,
    forma_pagamento = p_forma_pagamento,
    parcelas = p_parcelas
  where id = p_os_id;

  -- 4) Insere os itens novos + baixa o estoque (na variante, se houver).
  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_item_id := nullif(v_item->>'item_id', '')::uuid;
    v_var_id  := nullif(v_item->>'variante_id', '')::uuid;
    v_qtd := coalesce((v_item->>'quantidade')::int, 1);

    insert into os_itens (
      os_id, item_id, variante_id, descricao, quantidade, preco, custo, empresa_id
    )
    values (
      p_os_id, v_item_id, v_var_id, v_item->>'descricao', v_qtd,
      coalesce((v_item->>'preco')::bigint, 0),
      coalesce((v_item->>'custo')::bigint, 0),
      p_empresa_id
    );

    if v_var_id is not null then
      update catalogo_variantes set estoque = estoque - v_qtd where id = v_var_id;
      if v_item_id is not null then
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    elsif v_item_id is not null then
      select tipo into v_tipo from catalogo_itens where id = v_item_id;
      if v_tipo = 'produto' then
        update catalogo_itens set estoque = estoque - v_qtd where id = v_item_id;
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    end if;
  end loop;
end;
$$;

grant execute on function public.atualizar_os(
  uuid, uuid, uuid, uuid, status_os, bigint, bigint, bigint,
  forma_pagamento, int, jsonb
) to authenticated;
