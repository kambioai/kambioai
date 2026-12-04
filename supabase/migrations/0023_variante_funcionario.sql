-- PLAN-4 Fase 1b: o funcionário também cadastra o SKU da peça (código, preço de
-- venda, estoque, aplicação) — mas NUNCA custo nem lucro (CLAUDE.md §11).
--
-- A tabela catalogo_variantes tem RLS de escrita só-patrão (0022). Para o
-- funcionário gravar sem poder tocar na coluna `custo`, a escrita passa por este
-- RPC SECURITY DEFINER (mesmo padrão do registrar_os/atualizar_os): o servidor
-- controla as colunas. No INSERT o custo nasce 0 (o patrão preenche depois); no
-- UPDATE o custo é PRESERVADO (o funcionário nem envia). A autoria na auditoria
-- continua correta (auth.uid() vale dentro do SECURITY DEFINER). Qualquer membro
-- ativo da oficina pode chamar (e_membro) — patrão já escreve direto pela RLS.

create or replace function public.salvar_variante_funcionario(
  p_id uuid,
  p_item_id uuid,
  p_marca text,
  p_modelo text,
  p_ano_de int,
  p_ano_ate int,
  p_motor_versao text,
  p_codigo text,
  p_preco bigint,
  p_estoque int,
  p_estoque_minimo int
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_id uuid;
begin
  if p_id is null then
    select empresa_id into v_empresa from catalogo_itens where id = p_item_id;
    if v_empresa is null then
      raise exception 'Item inexistente.';
    end if;
    if not e_membro(v_empresa) then
      raise exception 'Sem permissão.';
    end if;
    insert into catalogo_variantes (
      item_id, marca, modelo, ano_de, ano_ate, motor_versao, codigo,
      custo, preco, estoque, estoque_minimo, empresa_id
    ) values (
      p_item_id, p_marca, p_modelo, p_ano_de, p_ano_ate,
      nullif(btrim(p_motor_versao), ''), nullif(btrim(p_codigo), ''),
      0, p_preco, p_estoque, p_estoque_minimo, v_empresa
    ) returning id into v_id;
    return v_id;
  else
    select empresa_id into v_empresa from catalogo_variantes where id = p_id;
    if v_empresa is null then
      raise exception 'Peça inexistente.';
    end if;
    if not e_membro(v_empresa) then
      raise exception 'Sem permissão.';
    end if;
    -- NÃO mexe em `custo` — o funcionário não vê nem define.
    update catalogo_variantes set
      marca = p_marca,
      modelo = p_modelo,
      ano_de = p_ano_de,
      ano_ate = p_ano_ate,
      motor_versao = nullif(btrim(p_motor_versao), ''),
      codigo = nullif(btrim(p_codigo), ''),
      preco = p_preco,
      estoque = p_estoque,
      estoque_minimo = p_estoque_minimo
    where id = p_id;
    return p_id;
  end if;
end;
$$;

grant execute on function public.salvar_variante_funcionario(
  uuid, uuid, text, text, int, int, text, text, bigint, int, int
) to authenticated;
