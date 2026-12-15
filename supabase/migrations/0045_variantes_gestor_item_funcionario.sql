-- 0045 — Permissões de catálogo: gerente nas variantes (SKU) + funcionário
-- cadastra item do catálogo (sem custo).
--
-- Dois ajustes que a PLAN-5 Fase 6 (gerente) e a PLAN-4 (funcionário/SKU)
-- deixaram de fora:
--
-- 1) catalogo_variantes ficou SÓ-PATRÃO (0022) e a 0031 (gerente) esqueceu de
--    abrir essas duas policies como fez com catalogo_itens/ordens_servico/etc.
--    Resultado: o gerente — que usa as telas do patrão e vê dinheiro — não lia
--    NEM escrevia "peça por carro". Troca e_patrao → e_gestor (patrão OU gerente),
--    igual ao resto do catálogo. O funcionário NÃO muda (continua na view sem
--    custo + RPC salvar_variante_funcionario). O liga/desliga do SKU segue
--    só-patrão (é empresas.sku_ativo, por empresas_update).
--
-- 2) O funcionário passa a CADASTRAR item no catálogo (produto/serviço) — mesma
--    tela do patrão, mas SEM custo (CLAUDE.md §11). Como catalogo_itens tem
--    escrita só-gestor (0031), a inclusão passa por este RPC SECURITY DEFINER
--    (mesmo padrão do salvar_variante_funcionario): o servidor controla as
--    colunas e o custo nasce 0 (o patrão/gerente preenche depois). Só INSERT —
--    o funcionário não edita preço nem exclui item (segue sem essas portas).

-- ===== 1) catalogo_variantes: patrão → gestor =====
drop policy if exists variantes_select_patrao on catalogo_variantes;
create policy variantes_select_gestor on catalogo_variantes for select
  using (e_gestor(empresa_id));

drop policy if exists variantes_escreve_patrao on catalogo_variantes;
create policy variantes_escreve_gestor on catalogo_variantes for all
  using (e_gestor(empresa_id)) with check (e_gestor(empresa_id));

-- ===== 2) RPC: funcionário adiciona item do catálogo (sem custo) =====
create or replace function public.adicionar_item_funcionario(
  p_nome text,
  p_tipo tipo_item,
  p_preco bigint,
  p_estoque int,
  p_estoque_minimo int,
  p_descricao text
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_id uuid;
begin
  -- Empresa do funcionário logado (vínculo ativo). Qualquer membro ativo pode
  -- cadastrar item; patrão/gerente já escrevem direto pela RLS.
  select empresa_id into v_empresa
  from membros
  where usuario_id = auth.uid() and ativo = true
  limit 1;
  if v_empresa is null then
    raise exception 'Sem permissão.';
  end if;

  if btrim(coalesce(p_nome, '')) = '' then
    raise exception 'Informe o nome do item.';
  end if;

  insert into catalogo_itens (
    nome, tipo, custo, preco, estoque, estoque_minimo, descricao, empresa_id
  ) values (
    btrim(p_nome),
    p_tipo,
    0,                                    -- custo nasce 0 (funcionário não define)
    greatest(coalesce(p_preco, 0), 0),
    case when p_tipo = 'servico' then 0 else greatest(coalesce(p_estoque, 0), 0) end,
    case when p_tipo = 'servico' then 0 else greatest(coalesce(p_estoque_minimo, 0), 0) end,
    case when p_tipo = 'servico' then nullif(btrim(coalesce(p_descricao, '')), '') else null end,
    v_empresa
  ) returning id into v_id;

  return v_id;
end;
$$;

grant execute on function public.adicionar_item_funcionario(
  text, tipo_item, bigint, int, int, text
) to authenticated;
