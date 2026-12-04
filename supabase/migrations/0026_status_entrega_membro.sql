-- PLAN-4 Fase 2e: o FUNCIONÁRIO muda status e entrega/recebe a OS.
--
-- Bug: o UPDATE direto em ordens_servico afetava 0 linhas pro funcionário —
-- pra LOCALIZAR a linha, a RLS aplica as policies de SELECT, e o SELECT de
-- ordens_servico é só-patrão (a base tem dinheiro). Resultado: 0 linhas, sem
-- erro. Além disso, calcular a taxa exige ler taxas_pagamento (também só-patrão).
--
-- Solução (padrão do projeto): SECURITY DEFINER que checa e_membro e grava,
-- lendo total/taxa por dentro. O patrão também usa (e_membro cobre os dois).

-- Mudar o status (fluxo do pátio). Qualquer membro ativo da oficina pode.
create or replace function public.mudar_status_os(
  p_os_id uuid,
  p_status status_os
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from ordens_servico where id = p_os_id;
  if v_empresa is null then
    raise exception 'OS não encontrada.' using errcode = 'no_data_found';
  end if;
  if not e_membro(v_empresa) then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege';
  end if;
  update ordens_servico set status = p_status where id = p_os_id;
end;
$$;
grant execute on function public.mudar_status_os(uuid, status_os) to authenticated;

-- Entregar/receber: marca entregue, grava a forma e calcula a taxa (lê o total
-- e o percentual por dentro — o funcionário não pode ler nenhum dos dois).
-- Devolve o total (pro aviso ao patrão).
create or replace function public.entregar_os(
  p_os_id uuid,
  p_forma forma_pagamento,
  p_parcelas int
) returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa uuid;
  v_total bigint;
  v_perc numeric;
  v_taxa bigint;
begin
  select empresa_id, total into v_empresa, v_total
  from ordens_servico where id = p_os_id;
  if v_empresa is null then
    raise exception 'OS não encontrada.' using errcode = 'no_data_found';
  end if;
  if not e_membro(v_empresa) then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege';
  end if;

  -- Percentual da forma/parcelas; fallback pro 1x; Pix/dinheiro = sem taxa.
  select percentual into v_perc from taxas_pagamento
   where empresa_id = v_empresa and forma = p_forma and parcelas = p_parcelas
   limit 1;
  if v_perc is null then
    select percentual into v_perc from taxas_pagamento
     where empresa_id = v_empresa and forma = p_forma and parcelas = 1
     limit 1;
  end if;
  v_perc := coalesce(v_perc, 0);
  v_taxa := round(v_total * v_perc / 100);

  update ordens_servico set
    status = 'entregue',
    forma_pagamento = p_forma,
    parcelas = p_parcelas,
    taxa = v_taxa
  where id = p_os_id;

  return v_total;
end;
$$;
grant execute on function public.entregar_os(uuid, forma_pagamento, int) to authenticated;
