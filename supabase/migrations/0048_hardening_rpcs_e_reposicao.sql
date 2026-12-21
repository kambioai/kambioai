-- 0048 — Tranca o EXECUTE de RPCs (tira do PUBLIC/anon) + aviso de reposição
-- automático por push quando o estoque cruza o mínimo.
--
-- Parte 1 (segurança, CLAUDE.md §4/§13.2): as RPCs SECURITY DEFINER já barram
-- sem sessão (auth.uid() nulo), mas o EXECUTE estava aberto a PUBLIC (que inclui
-- o papel anon). Defesa em profundidade: tiramos do PUBLIC e deixamos só
-- authenticated/service_role, como as demais RPCs do projeto.
--
-- Parte 2 (feature): quando o estoque de um produto baixa e CRUZA o mínimo,
-- cria um lembrete 'reposicao'. O cron de 1 min dispara o push aos GESTORES
-- (patrão + gerente). O painel segue mostrando o alerta derivado (estoque<=min).

-- ===== Parte 1: hardening dos grants =====

revoke all on function public.importar_catalogo(jsonb) from public;
grant execute on function public.importar_catalogo(jsonb)
  to authenticated, service_role;

revoke all on function public.adicionar_item_funcionario(
  text, tipo_item, bigint, integer, integer, text
) from public;
grant execute on function public.adicionar_item_funcionario(
  text, tipo_item, bigint, integer, integer, text
) to authenticated, service_role;

-- Função de trigger: ninguém a chama diretamente (o Postgres a executa como
-- parte do UPDATE, sem checar EXECUTE), então tirar do PUBLIC é seguro.
revoke all on function public.preencher_autor_nome() from public;

-- ===== Parte 2: aviso de reposição automático =====
-- Dedup natural: o cruzamento (OLD acima do mínimo → NEW no/abaixo do mínimo)
-- acontece UMA vez por episódio. Só volta a avisar depois de repor (estoque
-- sobe acima do mínimo) e cair de novo. Defensivo (EXCEPTION → NULL): um
-- problema no aviso NUNCA derruba a venda/ajuste que baixou o estoque.

create or replace function public.avisar_reposicao_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.tipo = 'produto'
     and new.estoque_minimo > 0
     and old.estoque > old.estoque_minimo
     and new.estoque <= new.estoque_minimo then
    begin
      insert into public.lembretes (texto, data_hora, tipo, empresa_id)
      values (
        'Estoque baixo: ' || new.nome || ' (resta ' || new.estoque ||
          '). Hora de repor.',
        now(),
        'reposicao',
        new.empresa_id
      );
    exception when others then
      null; -- aviso é best-effort; a operação segue normalmente
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_avisar_reposicao_item on public.catalogo_itens;
create trigger trg_avisar_reposicao_item
  after update of estoque on public.catalogo_itens
  for each row
  execute function public.avisar_reposicao_item();

-- Mesma regra para o estoque por carro/ano (SKU). O texto leva o nome do item
-- + marca/modelo da variante.
create or replace function public.avisar_reposicao_variante()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_item text;
begin
  if new.estoque_minimo > 0
     and old.estoque > old.estoque_minimo
     and new.estoque <= new.estoque_minimo then
    begin
      select nome into v_item from public.catalogo_itens where id = new.item_id;
      insert into public.lembretes (texto, data_hora, tipo, empresa_id)
      values (
        'Estoque baixo: ' || coalesce(v_item, 'peça') ||
          ' ' || new.marca || ' ' || new.modelo ||
          ' (resta ' || new.estoque || '). Hora de repor.',
        now(),
        'reposicao',
        new.empresa_id
      );
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_avisar_reposicao_variante on public.catalogo_variantes;
create trigger trg_avisar_reposicao_variante
  after update of estoque on public.catalogo_variantes
  for each row
  execute function public.avisar_reposicao_variante();
