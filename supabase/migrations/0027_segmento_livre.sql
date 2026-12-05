-- 0027_segmento_livre.sql — PLAN-5 Fase 1: segmento "Outro" no onboarding.
-- Quando a oficina não se encaixa nos segmentos prontos, o patrão escolhe
-- "Outro" e digita o próprio segmento. Guardamos o texto livre em
-- `empresas.segmento_livre`; o enum `segmento` ganha o valor 'outro'. Nesse
-- caso o catálogo-modelo começa vazio (o patrão monta na mão) — isso é do app,
-- sem efeito no banco.

-- Novo valor do enum (idempotente). ADD VALUE não pode ser USADO na mesma
-- transação em que é criado; aqui ninguém usa o literal 'outro', então é seguro.
alter type segmento add value if not exists 'outro';

-- Texto livre do segmento (só preenchido quando segmento = 'outro').
alter table empresas add column if not exists segmento_livre text;

-- A RPC do onboarding passa a aceitar e gravar o segmento livre. Como a
-- assinatura muda (novo parâmetro), troca-se a função antiga e refaz-se o grant.
drop function if exists public.criar_empresa_onboarding(text, text, segmento);

create or replace function public.criar_empresa_onboarding(
  p_nome text,
  p_cidade text,
  p_segmento segmento,
  p_segmento_livre text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  select empresa_id into v_id
  from membros
  where usuario_id = auth.uid() and ativo = true
  limit 1;
  if v_id is not null then
    return v_id;
  end if;

  -- O servidor (`criarEmpresa`) só envia `p_segmento_livre` quando o segmento é
  -- "outro"; nos demais ele vem null. Guardamos o texto aparado (vazio → null)
  -- sem referenciar o literal 'outro' aqui, para não "usar" o valor novo do enum
  -- na mesma transação em que ele é criado.
  insert into empresas (nome, cidade, segmento, segmento_livre)
  values (p_nome, p_cidade, p_segmento, nullif(btrim(p_segmento_livre), ''))
  returning id into v_id;

  insert into membros (usuario_id, empresa_id, papel, ativo)
  values (auth.uid(), v_id, 'patrao', true);

  return v_id;
end;
$$;

grant execute on function public.criar_empresa_onboarding(text, text, segmento, text)
  to authenticated;
