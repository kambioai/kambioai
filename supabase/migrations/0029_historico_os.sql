-- 0029_historico_os.sql — PLAN-5 Fase 5
-- Histórico de edições de OS/orçamento no Pátio, para os DOIS perfis.
--
-- Por que uma RPC (e não ler `auditoria` direto): a tabela `auditoria` tem RLS
-- só-patrão (0002) e o JSONB `antes`/`depois` carrega as colunas de dinheiro
-- (`custo_total`, `taxa`). Então o funcionário não pode ler a tabela — nem por
-- engano de tela. Esta função SECURITY DEFINER dá um caminho seguro: faz o
-- escopo por empresa (via `membros` + `auth.uid()`, nunca por valor do cliente)
-- e só devolve VALOR/CUSTO quando quem chama é patrão. O funcionário recebe o
-- histórico "sem dinheiro" (valor e custo = null) — só ação, veículo, autor,
-- status antes→depois e data. Multi-tenant: um usuário só vê a própria empresa.
--
-- Nota: hoje usa `e_patrao`. A Fase 6 (gerente) troca por `e_gestor` para o
-- gerente também ver valor/custo. Só edições de `ordens_servico` entram aqui
-- (o Pátio é de OS/orçamento); catálogo/empresa seguem auditados no banco.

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
  v_patrao boolean;
begin
  -- Empresa de quem chama (membro ativo). Sem vínculo → nada.
  select m.empresa_id into v_empresa
  from membros m
  where m.usuario_id = auth.uid() and m.ativo = true
  limit 1;

  if v_empresa is null then
    return;
  end if;

  v_patrao := e_patrao(v_empresa);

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
    -- Dinheiro só para o patrão (funcionário recebe null).
    case when v_patrao then l.total_antes end as total_antes,
    case when v_patrao then l.total_depois end as total_depois,
    case when v_patrao then l.custo_antes end as custo_antes,
    case when v_patrao then l.custo_depois end as custo_depois,
    -- Edição feita depois do serviço começar (status anterior ≠ orçamento).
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
