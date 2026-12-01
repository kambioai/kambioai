-- Fase 3 (PLAN-2 / M1.4): descrição opcional do serviço.
-- O patrão pode descrever um serviço para agregar valor ao apresentar o
-- orçamento ao cliente. Coluna nula (produtos não usam).
alter table public.catalogo_itens
  add column if not exists descricao text;
