-- PLAN-4 Fase 2: a OS guarda qual VARIANTE (peça por carro/ano) foi usada, e a
-- baixa de estoque acontece na variante certa (não no item genérico). Com SKU
-- desligado, variante_id vem null e tudo se comporta como antes.

alter table public.os_itens
  add column if not exists variante_id uuid
    references public.catalogo_variantes(id) on delete set null;
create index if not exists idx_os_itens_variante on os_itens(variante_id);

-- registrar_os: mesma assinatura (os valores vêm do servidor). Agora cada item
-- do JSON pode trazer `variante_id`; quando vem, a baixa é na variante.
create or replace function public.registrar_os(
  p_empresa_id uuid,
  p_veiculo_id uuid,
  p_cliente_id uuid,
  p_status status_os,
  p_total bigint,
  p_custo_total bigint,
  p_taxa bigint,
  p_forma_pagamento forma_pagamento,
  p_parcelas int,
  p_origem origem_lancamento,
  p_transcricao text,
  p_itens jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_os_id uuid;
  v_item jsonb;
  v_item_id uuid;
  v_var_id uuid;
  v_qtd int;
  v_tipo tipo_item;
begin
  if not e_membro(p_empresa_id) then
    raise exception 'Sem acesso a esta empresa.'
      using errcode = 'insufficient_privilege';
  end if;

  insert into ordens_servico (
    veiculo_id, cliente_id, status, total, custo_total, taxa,
    forma_pagamento, parcelas, autor_id, origem, transcricao, empresa_id
  ) values (
    p_veiculo_id, p_cliente_id, p_status, p_total, p_custo_total, p_taxa,
    p_forma_pagamento, p_parcelas, auth.uid(), p_origem, p_transcricao, p_empresa_id
  )
  returning id into v_os_id;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_item_id := nullif(v_item->>'item_id', '')::uuid;
    v_var_id  := nullif(v_item->>'variante_id', '')::uuid;
    v_qtd := coalesce((v_item->>'quantidade')::int, 1);

    insert into os_itens (
      os_id, item_id, variante_id, descricao, quantidade, preco, custo, empresa_id
    )
    values (
      v_os_id, v_item_id, v_var_id, v_item->>'descricao', v_qtd,
      coalesce((v_item->>'preco')::bigint, 0),
      coalesce((v_item->>'custo')::bigint, 0),
      p_empresa_id
    );

    if v_var_id is not null then
      -- Baixa na VARIANTE (peça por carro/ano); histórico fica no item genérico.
      update catalogo_variantes set estoque = estoque - v_qtd where id = v_var_id;
      if v_item_id is not null then
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    elsif v_item_id is not null then
      -- Sem variante: baixa no item do catálogo (comportamento de sempre).
      select tipo into v_tipo from catalogo_itens where id = v_item_id;
      if v_tipo = 'produto' then
        update catalogo_itens set estoque = estoque - v_qtd where id = v_item_id;
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    end if;
  end loop;

  return v_os_id;
end;
$$;

grant execute on function public.registrar_os(
  uuid, uuid, uuid, status_os, bigint, bigint, bigint,
  forma_pagamento, int, origem_lancamento, text, jsonb
) to authenticated;
