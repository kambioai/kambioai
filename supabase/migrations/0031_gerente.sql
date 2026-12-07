-- 0031_gerente.sql — PLAN-5 Fase 6 (parte 2 de 2): permissões do gerente.
--
-- Aplique a 0030_gerente_enum.sql ANTES desta (o literal 'gerente' já precisa
-- existir e estar commitado). Aqui mora o coração da Fase 6: o gerente passa a
-- ler as tabelas-base COM dinheiro (como o patrão) e a gerenciar funcionários,
-- mas continua barrado em cobrança, exclusão da empresa, criação de gerentes e
-- edição de custos/taxas — tudo no BANCO (RLS), além da repetição no servidor.
--
-- Princípio: o funcionário NÃO muda nada — ele continua lendo só as views sem
-- dinheiro. Só abrimos as portas de dinheiro para o patrão OU gerente (e_gestor).

-- ===== Helpers de papel =====

-- e_gestor = patrão OU gerente. É o novo "quem pode ver dinheiro". Substitui
-- e_patrao nas LEITURAS financeiras; nas regras exclusivas do dono (cobrança,
-- excluir empresa, custos/taxas) continua valendo e_patrao.
create or replace function public.e_gestor(emp uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from membros
    where usuario_id = auth.uid()
      and empresa_id = emp
      and papel in ('patrao', 'gerente')
      and ativo = true
  )
$$;

-- e_gerente = SÓ gerente (não o patrão). Usado nas policies em que o gerente
-- tem um poder RESTRITO que o patrão já tem por outra policy — gerenciar apenas
-- FUNCIONÁRIOS (membros/convites com papel = 'funcionario').
create or replace function public.e_gerente(emp uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from membros
    where usuario_id = auth.uid()
      and empresa_id = emp
      and papel = 'gerente'
      and ativo = true
  )
$$;

grant execute on function public.e_gestor(uuid) to authenticated;
grant execute on function public.e_gerente(uuid) to authenticated;

-- ===== Leituras COM dinheiro: patrão → gestor (patrão OU gerente) =====

-- catalogo_itens: ler e escrever custo/preço (o gerente ajusta o catálogo).
-- (O liga/desliga do SKU é da empresa → continua só-patrão por empresas_update.)
drop policy if exists catalogo_select_patrao on catalogo_itens;
create policy catalogo_select_gestor on catalogo_itens for select
  using (e_gestor(empresa_id));
drop policy if exists catalogo_escreve_patrao on catalogo_itens;
create policy catalogo_escreve_gestor on catalogo_itens for all
  using (e_gestor(empresa_id)) with check (e_gestor(empresa_id));

-- ordens_servico: ler com total/custo/taxa; editar QUALQUER OS (como o patrão);
-- excluir. O funcionário continua só com as PRÓPRIAS (autor_id = auth.uid()).
-- Dia já fechado continua só-patrão (trigger bloquear_dia_fechado, 0004).
drop policy if exists os_select_patrao on ordens_servico;
create policy os_select_gestor on ordens_servico for select
  using (e_gestor(empresa_id));
drop policy if exists os_update on ordens_servico;
create policy os_update on ordens_servico for update
  using (
    e_gestor(empresa_id)
    or (e_membro(empresa_id) and autor_id = auth.uid())
  )
  with check (
    e_gestor(empresa_id)
    or (e_membro(empresa_id) and autor_id = auth.uid())
  );
drop policy if exists os_delete_patrao on ordens_servico;
create policy os_delete_gestor on ordens_servico for delete
  using (e_gestor(empresa_id));

-- os_itens: ler com custo; excluir (insert/update seguem e_membro).
drop policy if exists os_itens_select_patrao on os_itens;
create policy os_itens_select_gestor on os_itens for select
  using (e_gestor(empresa_id));
drop policy if exists os_itens_delete_patrao on os_itens;
create policy os_itens_delete_gestor on os_itens for delete
  using (e_gestor(empresa_id));

-- movimentos_estoque: ler (custo/ajuste). Insert segue e_membro.
drop policy if exists mov_select_patrao on movimentos_estoque;
create policy mov_select_gestor on movimentos_estoque for select
  using (e_gestor(empresa_id));

-- auditoria: o histórico (com dinheiro) agora é do gestor. A RPC historico_os
-- (recriada abaixo) devolve valor/custo só pra gestor; o funcionário recebe null.
drop policy if exists auditoria_select_patrao on auditoria;
create policy auditoria_select_gestor on auditoria for select
  using (e_gestor(empresa_id));

-- uso_ia: o gerente vê o uso de IA da própria empresa (não é cobrança).
drop policy if exists uso_ia_select_patrao on uso_ia;
create policy uso_ia_select_gestor on uso_ia for select
  using (e_gestor(empresa_id));

-- fechamentos: o gerente também fecha o caixa. (Dia já fechado só o patrão
-- reabre/edita, pelo trigger.) A leitura já era de qualquer membro.
drop policy if exists fechamentos_patrao on fechamentos;
create policy fechamentos_gestor on fechamentos for all
  using (e_gestor(empresa_id)) with check (e_gestor(empresa_id));

-- ===== Custos fixos e taxas: o gerente VÊ, mas NÃO edita =====
-- A policy "for all" com e_patrao continua (escrita só-patrão). Adicionamos uma
-- policy SÓ de SELECT para o gestor — como policies são permissivas (OR), o
-- patrão lê pelas duas e o gerente lê por esta; a escrita segue só-patrão.
create policy custos_select_gestor on custos_fixos for select
  using (e_gestor(empresa_id));
create policy taxas_select_gestor on taxas_pagamento for select
  using (e_gestor(empresa_id));

-- ===== Equipe: o gerente gerencia só FUNCIONÁRIOS =====
-- O patrão já gerencia tudo (membros_patrao_escreve / convites_patrao). Aqui o
-- gerente ganha poder SÓ sobre linhas com papel = 'funcionario': o `using` o
-- impede de tocar em patrão/gerente, e o `with check` o impede de promover
-- alguém a gerente/patrão. Assim o gerente NÃO cria/remove outros gerentes.
create policy membros_gerente_funcionario on membros for all
  using (e_gerente(empresa_id) and papel = 'funcionario')
  with check (e_gerente(empresa_id) and papel = 'funcionario');

create policy convites_gerente_funcionario on convites for all
  using (e_gerente(empresa_id) and papel = 'funcionario')
  with check (e_gerente(empresa_id) and papel = 'funcionario');

-- ===== historico_os: e_patrao → e_gestor (gerente também vê dinheiro) =====
create or replace function public.historico_os()
returns table (
  id uuid,
  registro_id uuid,
  acao text,
  data timestamptz,
  autor_id uuid,
  autor_nome text,
  autor_papel text,
  placa text,
  modelo text,
  status_antes text,
  status_depois text,
  total_antes bigint,
  total_depois bigint,
  custo_antes bigint,
  custo_depois bigint,
  depois_do_servico boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_gestor boolean;
begin
  select m.empresa_id into v_empresa
  from membros m
  where m.usuario_id = auth.uid() and m.ativo = true
  limit 1;

  if v_empresa is null then
    return;
  end if;

  -- Dinheiro no histórico é pra gestor (patrão OU gerente). Funcionário: null.
  v_gestor := e_gestor(v_empresa);

  return query
  with linhas as (
    select
      a.id,
      a.registro_id,
      case
        when a.antes is null then 'criada'
        when a.depois is null then 'excluida'
        else 'alterada'
      end as acao,
      a.data,
      a.autor_id,
      coalesce(
        nullif(btrim(m.nome), ''),
        case
          when m.papel = 'patrao' then 'Patrão'
          when m.papel = 'gerente' then 'Gerente'
          when m.papel = 'funcionario' then 'Funcionário'
          else '—'
        end
      ) as autor_nome,
      m.papel::text as autor_papel,
      coalesce(a.depois ->> 'veiculo_id', a.antes ->> 'veiculo_id') as veiculo_id,
      nullif(a.antes ->> 'status', '') as status_antes,
      nullif(a.depois ->> 'status', '') as status_depois,
      (a.antes ->> 'total')::bigint as total_antes,
      (a.depois ->> 'total')::bigint as total_depois,
      (a.antes ->> 'custo_total')::bigint as custo_antes,
      (a.depois ->> 'custo_total')::bigint as custo_depois
    from auditoria a
    left join membros m
      on m.usuario_id = a.autor_id and m.empresa_id = a.empresa_id
    where a.empresa_id = v_empresa
      and a.tabela = 'ordens_servico'
  )
  select
    l.id,
    l.registro_id,
    l.acao,
    l.data,
    l.autor_id,
    l.autor_nome,
    l.autor_papel,
    v.placa,
    v.modelo,
    l.status_antes,
    l.status_depois,
    case when v_gestor then l.total_antes end as total_antes,
    case when v_gestor then l.total_depois end as total_depois,
    case when v_gestor then l.custo_antes end as custo_antes,
    case when v_gestor then l.custo_depois end as custo_depois,
    (l.acao = 'alterada'
       and l.status_antes is not null
       and l.status_antes <> 'orcamento') as depois_do_servico
  from linhas l
  left join veiculos v on v.id = l.veiculo_id::uuid
  order by l.data desc
  limit 200;
end;
$$;

grant execute on function public.historico_os() to authenticated;

-- ===== atualizar_os: autoria e_patrao → e_gestor (gerente edita qualquer OS) =====
-- Mesma função da 0025; muda só a checagem de autoria. O resto (estorno/baixa de
-- estoque na variante, auditoria por trigger, dia-fechado só-patrão) é idêntico.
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
