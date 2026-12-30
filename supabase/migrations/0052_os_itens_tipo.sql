-- 0052 — PLAN-11 Fase 1: cada item da OS guarda o TIPO (peça ou serviço).
--
-- O PDF e a nota fiscal passam a ler a OS como ela foi SALVA (preço, tipo e
-- total), em vez de recalcular pelo catálogo atual. Pra isso:
--   (1) os_itens.tipo — null = avulso "a definir" (ninguém disse se é peça ou
--       serviço);
--   (2) o trigger de preço passa a respeitar a PEÇA por carro/ano, o gerente e
--       o preço histórico;
--   (3) preenche o tipo das OS antigas SEM mexer em preço;
--   (4) registrar_os / atualizar_os gravam o tipo;
--   (5) a view do funcionário ganha a coluna (não é dado de dinheiro).
--
-- Compatível com o app antigo: quem não manda `tipo` grava avulso como null.

begin;

-- ===== (1) Coluna =====
alter table public.os_itens add column if not exists tipo tipo_item;

comment on column public.os_itens.tipo is
  'PLAN-11: peça (produto) ou serviço, gravado na venda. Null = item avulso a definir.';

-- ===== (2) Preço oficial: respeita a variante e o gerente =====
-- Antes (0004): quem não era PATRÃO tinha preço/custo trocados pelos do item
-- GENÉRICO, mesmo quando a OS usava uma peça por carro/ano (0024) — o item ficava
-- salvo com um preço e o total da OS com outro. E o gerente, que lança como o
-- patrão (0031), caía na mesma regra. O funcionário continua sem definir preço.
--
-- E em UPDATE do MESMO item o preço da venda é mantido. Antes, qualquer update sem
-- gestor logado (ex.: rotina do servidor, ou o "set null" ao apagar uma variante)
-- regravava o preço histórico com o do catálogo de hoje.
create or replace function public.forcar_preco_catalogo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_preco bigint;
  v_custo bigint;
begin
  if new.item_id is not null and not e_gestor(new.empresa_id) then
    if tg_op = 'UPDATE'
       and new.item_id is not distinct from old.item_id
       and (new.variante_id is null
            or new.variante_id is not distinct from old.variante_id) then
      new.preco := old.preco;
      new.custo := old.custo;
      return new;
    end if;

    if new.variante_id is not null then
      select preco, custo into v_preco, v_custo
      from catalogo_variantes
      where id = new.variante_id and item_id = new.item_id;
    else
      select preco, custo into v_preco, v_custo
      from catalogo_itens where id = new.item_id;
    end if;
    if found then
      new.preco := v_preco;
      new.custo := v_custo;
    end if;
  end if;
  return new;
end;
$$;

-- ===== (3) OS antigas =====
-- Só o tipo muda: o trigger do passo (2) garante que preço e custo ficam como na
-- venda (com o trigger antigo este UPDATE reescreveria o preço histórico).
update public.os_itens oi
   set tipo = ci.tipo
  from public.catalogo_itens ci
 where ci.id = oi.item_id
   and oi.tipo is null;

-- ===== (4) Gravação =====
-- Iguais às versões anteriores (0024 e 0031); muda só o tipo do item. As
-- permissões (0037) são preservadas pelo CREATE OR REPLACE.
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

    -- Tipo: item do catálogo → sempre o do catálogo; avulso → o informado
    -- (Peça/Serviço no cartão) ou null = "a definir".
    if v_item_id is not null then
      select tipo into v_tipo from catalogo_itens where id = v_item_id;
    else
      v_tipo := nullif(v_item->>'tipo', '')::tipo_item;
    end if;

    insert into os_itens (
      os_id, item_id, variante_id, descricao, quantidade, preco, custo, empresa_id,
      tipo
    )
    values (
      v_os_id, v_item_id, v_var_id, v_item->>'descricao', v_qtd,
      coalesce((v_item->>'preco')::bigint, 0),
      coalesce((v_item->>'custo')::bigint, 0),
      p_empresa_id,
      v_tipo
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

  -- Gestor (patrão OU gerente) edita qualquer OS; o funcionário só as próprias.
  if not e_gestor(p_empresa_id)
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

    -- Tipo: item do catálogo → sempre o do catálogo; avulso → o informado
    -- (Peça/Serviço no cartão) ou null = "a definir".
    if v_item_id is not null then
      select tipo into v_tipo from catalogo_itens where id = v_item_id;
    else
      v_tipo := nullif(v_item->>'tipo', '')::tipo_item;
    end if;

    insert into os_itens (
      os_id, item_id, variante_id, descricao, quantidade, preco, custo, empresa_id,
      tipo
    )
    values (
      p_os_id, v_item_id, v_var_id, v_item->>'descricao', v_qtd,
      coalesce((v_item->>'preco')::bigint, 0),
      coalesce((v_item->>'custo')::bigint, 0),
      p_empresa_id,
      v_tipo
    );

    if v_var_id is not null then
      update catalogo_variantes set estoque = estoque - v_qtd where id = v_var_id;
      if v_item_id is not null then
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    elsif v_item_id is not null then
      if v_tipo = 'produto' then
        update catalogo_itens set estoque = estoque - v_qtd where id = v_item_id;
        insert into movimentos_estoque (item_id, quantidade, motivo, autor_id, empresa_id)
        values (v_item_id, -v_qtd, 'venda', auth.uid(), p_empresa_id);
      end if;
    end if;
  end loop;
end;
$$;

-- ===== (5) View do funcionário (coluna nova no fim) =====
create or replace view vw_os_itens_funcionario
with (security_invoker = false) as
  select
    id, os_id, item_id, descricao, quantidade, preco, empresa_id, criado_em,
    variante_id, tipo
  from os_itens
  where empresa_id in (select empresas_do_usuario());
grant select on vw_os_itens_funcionario to authenticated;

commit;
