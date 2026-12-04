-- PLAN-4 Fase 1: controle de peças por aplicação (SKU).
-- A mesma peça do mesmo modelo tem código/preço diferentes por ano (às vezes por
-- motor/versão). Mecânica, auto center e autoelétrica controlam isso; a maioria
-- não — por isso é um TOGGLE por oficina (empresas.sku_ativo, default DESLIGADO).
-- A variante é filha de catalogo_itens (o item genérico que a IA casa). A IA
-- NUNCA vê variante; quem resolve é o servidor (próximas fases). Padrões do
-- projeto: dinheiro na base → só-patrão por RLS; funcionário lê por VIEW sem
-- custo; auditoria por trigger (CLAUDE.md §4/§5).

-- ===== toggle por oficina =====
alter table public.empresas
  add column if not exists sku_ativo boolean not null default false;

-- ===== novos segmentos de veículo (sem repetir os existentes) =====
-- Só nichos que de fato controlam peça por aplicação (o toggle define o padrão).
alter type segmento add value if not exists 'auto_center';
alter type segmento add value if not exists 'autoeletrica';
alter type segmento add value if not exists 'mecanica_diesel';
alter type segmento add value if not exists 'ar_condicionado';

-- ===== catalogo_variantes (filha do item genérico) =====
create table if not exists public.catalogo_variantes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references catalogo_itens(id) on delete cascade,
  marca text not null,
  modelo text not null,
  ano_de int,                              -- faixa de aplicação (null = qualquer)
  ano_ate int,                             -- um único ano preenche os dois iguais
  motor_versao text,                       -- só quando a peça varia por motor/versão
  codigo text,                             -- código da peça (digitado/colado)
  custo bigint not null default 0,         -- centavos
  preco bigint not null default 0,         -- centavos
  estoque int not null default 0,
  estoque_minimo int not null default 0,
  empresa_id uuid not null references empresas(id) on delete cascade,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists idx_variantes_item on catalogo_variantes(item_id);
create index if not exists idx_variantes_empresa on catalogo_variantes(empresa_id);
create trigger trg_variantes_atualizado before update on catalogo_variantes
  for each row execute function public.tocar_atualizado_em();

-- ===== RLS: dinheiro na tabela-base → só o patrão lê =====
-- Funcionário lê por vw_catalogo_variantes_funcionario (sem custo), abaixo.
alter table public.catalogo_variantes enable row level security;
create policy variantes_select_patrao on catalogo_variantes for select
  using (e_patrao(empresa_id));
create policy variantes_escreve_patrao on catalogo_variantes for all
  using (e_patrao(empresa_id)) with check (e_patrao(empresa_id));

-- ===== view do funcionário: preço de venda, SEM custo =====
create view vw_catalogo_variantes_funcionario
with (security_invoker = false) as
  select
    id, item_id, marca, modelo, ano_de, ano_ate, motor_versao,
    codigo, preco, estoque, estoque_minimo, empresa_id, criado_em, atualizado_em
  from catalogo_variantes
  where empresa_id in (select empresas_do_usuario());

-- ===== auditoria (CLAUDE.md §5 invariante 3) =====
create trigger trg_auditoria_variantes
  after insert or update or delete on catalogo_variantes
  for each row execute function public.registrar_auditoria();

-- ===== grants (API access automático desligado — ver 0006/0014) =====
grant select, insert, update, delete on public.catalogo_variantes to authenticated;
grant select, insert, update, delete on public.catalogo_variantes to service_role;
grant select on public.vw_catalogo_variantes_funcionario to authenticated;
grant select on public.vw_catalogo_variantes_funcionario to service_role;
