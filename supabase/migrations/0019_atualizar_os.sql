-- 0019_atualizar_os.sql — Edição transacional de uma OS existente (PLAN-3 Fase 4).
-- Espelha registrar_os (0009): estorna o estoque dos itens atuais, troca os
-- itens, atualiza a OS e baixa o estoque novo — tudo numa transação. Os VALORES
-- já vêm calculados pelo servidor (a IA/tela nunca calcula). SECURITY DEFINER
-- para o funcionário poder editar (a RLS de ordens_servico é só-patrão); os
-- triggers de dia-fechado, preço-do-catálogo e auditoria continuam valendo.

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
  v_qtd int;
  v_tipo tipo_item;
  v_old record;
begin
  if not e_membro(p_empresa_id) then
    raise exception 'Sem acesso a esta empresa.'
      using errcode = 'insufficient_privilege';
  end if;

  -- A OS tem que ser desta empresa.
  if not exists (
    select 1 from ordens_servico
    where id = p_os_id and empresa_id = p_empresa_id
  ) then
    raise exception 'OS não encontrada.' using errcode = 'no_data_found';
  end if;

  -- Funcionário só edita os PRÓPRIOS lançamentos (patrão edita qualquer um).
  if not e_patrao(p_empresa_id)
     and (select autor_id from ordens_servico where id = p_os_id)
         is distinct from auth.uid() then
    raise exception 'Você só pode editar os seus lançamentos.'
      using errcode = 'insufficient_privilege';
  end if;

  -- 1) Estorna o estoque dos itens atuais (só produtos do catálogo).
  for v_old in
    select oi.item_id, oi.quantidade
    from os_itens oi
    join catalogo_itens ci on ci.id = oi.item_id
    where oi.os_id = p_os_id and ci.tipo = 'produto'
  loop
    update catalogo_itens set estoque = estoque + v_old.quantidade
    where id = v_old.item_id;
    insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
    values (v_old.item_id, v_old.quantidade, 'ajuste', auth.uid(), p_empresa_id);
  end loop;

  -- 2) Remove os itens atuais.
  delete from os_itens where os_id = p_os_id;

  -- 3) Atualiza a OS (dispara os triggers de dia-fechado e de auditoria).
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

  -- 4) Insere os itens novos + baixa o estoque (igual ao registrar_os).
  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_item_id := nullif(v_item->>'item_id', '')::uuid;
    v_qtd := coalesce((v_item->>'quantidade')::int, 1);

    insert into os_itens (os_id, item_id, descricao, quantidade, preco, custo, empresa_id)
    values (
      p_os_id, v_item_id, v_item->>'descricao', v_qtd,
      coalesce((v_item->>'preco')::bigint, 0),
      coalesce((v_item->>'custo')::bigint, 0),
      p_empresa_id
    );

    if v_item_id is not null then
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
