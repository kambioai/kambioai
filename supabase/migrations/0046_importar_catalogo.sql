-- 0046 — Importação de catálogo/estoque por planilha (PLAN-8, Fase 2).
--
-- RPC transacional: grava N itens (e suas variantes/SKU) de uma vez, ou nada.
-- O servidor já validou e converteu dinheiro em centavos (lib/importacao);
-- aqui mora a regra que o BANCO garante (CLAUDE.md §13.2):
--   • empresa vem da SESSÃO (auth.uid()), nunca da planilha — isolamento;
--   • só PATRÃO/GERENTE importa (a planilha tem custo; funcionário nunca vê
--     custo) → e_gestor(empresa). SECURITY DEFINER para gravar em catalogo_itens
--     (escrita só-gestor por RLS) controlando as colunas pelo servidor;
--   • item com nome repetido (já no catálogo da empresa) → PULA e reporta
--     (não sobrescreve — decisão do dono);
--   • se algum item traz variante, liga o controle por peça/ano (sku_ativo).
--
-- Entrada: jsonb array de itens:
--   { nome, tipo, custo, preco, estoque, estoque_minimo, descricao,
--     variantes: [ { marca, modelo, ano_de, ano_ate, motor_versao, codigo,
--                    custo, preco, estoque, estoque_minimo } ] }
-- Saída: { inseridos, ignorados, variantes, ignorados_nomes: [...] }

create or replace function public.importar_catalogo(p_itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_item jsonb;
  v_var jsonb;
  v_nome text;
  v_tipo tipo_item;
  v_eh_produto boolean;
  v_item_id uuid;
  v_inseridos int := 0;
  v_ignorados int := 0;
  v_variantes int := 0;
  v_tem_variante boolean := false;
  v_ignorados_nomes text[] := array[]::text[];
begin
  -- Empresa do usuário logado (vínculo ativo).
  select empresa_id into v_empresa
  from membros
  where usuario_id = auth.uid() and ativo = true
  limit 1;
  if v_empresa is null then
    raise exception 'Sem permissão.';
  end if;

  -- Só patrão/gerente (a planilha carrega custo).
  if not e_gestor(v_empresa) then
    raise exception 'Só o patrão ou gerente pode importar planilha.';
  end if;

  if jsonb_typeof(p_itens) is distinct from 'array' then
    raise exception 'Formato de importação inválido.';
  end if;

  for v_item in select * from jsonb_array_elements(p_itens)
  loop
    v_nome := btrim(coalesce(v_item->>'nome', ''));
    if v_nome = '' then
      continue; -- o servidor já valida; defesa extra
    end if;

    -- Repetido (mesmo nome, ignorando caixa) → pula e reporta.
    if exists (
      select 1 from catalogo_itens
      where empresa_id = v_empresa and lower(nome) = lower(v_nome)
    ) then
      v_ignorados := v_ignorados + 1;
      v_ignorados_nomes := array_append(v_ignorados_nomes, v_nome);
      continue;
    end if;

    v_tipo := coalesce(nullif(v_item->>'tipo', ''), 'produto')::tipo_item;
    v_eh_produto := v_tipo = 'produto';

    insert into catalogo_itens (
      nome, tipo, custo, preco, estoque, estoque_minimo, descricao, empresa_id
    ) values (
      v_nome,
      v_tipo,
      greatest(coalesce((v_item->>'custo')::bigint, 0), 0),
      greatest(coalesce((v_item->>'preco')::bigint, 0), 0),
      case when v_eh_produto then greatest(coalesce((v_item->>'estoque')::int, 0), 0) else 0 end,
      case when v_eh_produto then greatest(coalesce((v_item->>'estoque_minimo')::int, 0), 0) else 0 end,
      case when not v_eh_produto then nullif(btrim(coalesce(v_item->>'descricao', '')), '') else null end,
      v_empresa
    ) returning id into v_item_id;
    v_inseridos := v_inseridos + 1;

    -- Variantes (peça por carro/ano), quando houver.
    if jsonb_typeof(v_item->'variantes') = 'array' then
      for v_var in select * from jsonb_array_elements(v_item->'variantes')
      loop
        insert into catalogo_variantes (
          item_id, marca, modelo, ano_de, ano_ate, motor_versao, codigo,
          custo, preco, estoque, estoque_minimo, empresa_id
        ) values (
          v_item_id,
          btrim(coalesce(v_var->>'marca', '')),
          btrim(coalesce(v_var->>'modelo', '')),
          (v_var->>'ano_de')::int,
          (v_var->>'ano_ate')::int,
          nullif(btrim(coalesce(v_var->>'motor_versao', '')), ''),
          nullif(btrim(coalesce(v_var->>'codigo', '')), ''),
          greatest(coalesce((v_var->>'custo')::bigint, 0), 0),
          greatest(coalesce((v_var->>'preco')::bigint, 0), 0),
          greatest(coalesce((v_var->>'estoque')::int, 0), 0),
          greatest(coalesce((v_var->>'estoque_minimo')::int, 0), 0),
          v_empresa
        );
        v_variantes := v_variantes + 1;
        v_tem_variante := true;
      end loop;
    end if;
  end loop;

  -- Qualquer variante importada liga o controle por peça/ano da oficina.
  if v_tem_variante then
    update empresas set sku_ativo = true where id = v_empresa and sku_ativo = false;
  end if;

  return jsonb_build_object(
    'inseridos', v_inseridos,
    'ignorados', v_ignorados,
    'variantes', v_variantes,
    'ignorados_nomes', to_jsonb(v_ignorados_nomes)
  );
end;
$$;

grant execute on function public.importar_catalogo(jsonb) to authenticated;
