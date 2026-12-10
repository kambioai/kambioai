-- PLAN-7 Fase 6 — Captura das frases que a IA não entendeu.
--
-- Quando a INTERPRETAÇÃO falha (erro do LLM, JSON inválido, JSON fora do
-- esquema mesmo depois do retry), a rota de voz grava aqui a transcrição + o
-- motivo + a empresa + a data. O admin lê esta tabela na tela "Uso da IA"
-- ("Frases que a IA não entendeu") pra ajustar vocabulário/sinônimos.
--
-- Falhas de CAPTURA de áudio (silêncio, mic mudo) NÃO entram aqui — não há
-- frase pra guardar; elas só avisam o usuário na hora.
--
-- Isolamento: `empresa_id` como toda tabela de oficina. RLS ligada SEM policy
-- => ninguém (anon/authenticated) lê nem escreve; só a SERVICE ROLE acessa
-- (igual a `cupons`/`chamados`/`suporte_acessos`). A rota de voz insere via
-- service role; o admin lê via service role, sempre atrás da checagem de admin.

create table if not exists public.frases_nao_entendidas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  transcricao text not null,
  motivo text not null,
  criado_em timestamptz not null default now()
);

alter table public.frases_nao_entendidas enable row level security;

-- Só a SERVICE ROLE acessa (igual a `cupons`): anon/authenticated ficam sem
-- DML (nem SELECT/INSERT) — a RLS sem policy já negaria, o grant é a 2ª trava.
grant select, insert, update, delete on public.frases_nao_entendidas to service_role;

-- Leitura do admin ordena por data (desc) e filtra por empresa.
create index if not exists idx_frases_nao_entendidas_criado_em
  on public.frases_nao_entendidas (criado_em desc);
create index if not exists idx_frases_nao_entendidas_empresa
  on public.frases_nao_entendidas (empresa_id);

comment on table public.frases_nao_entendidas is
  'PLAN-7 F6: frases cuja interpretação pela IA falhou (transcrição+motivo). Só service role (admin lê; rota de voz insere).';
