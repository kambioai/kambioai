-- 0049 — Nota Fiscal (PLAN-9, Opção B: integração aberta).
--
-- O Kambio NÃO emite nota. Ele repassa os dados de uma OS pronta (SÓ valores de
-- venda) pro sistema fiscal que a própria oficina usa, e guarda o retorno
-- (número/chave/PDF) pra mostrar ao dono. Três tabelas:
--
--   fiscal_config   — config NÃO-secreta por oficina (ativo, modo, webhook_url,
--                     prefixo da API key, dados do emitente). Membro LÊ (pra
--                     mostrar estado/botão); GESTOR escreve. Nada de segredo aqui.
--   fiscal_segredos — webhook_secret_hash + api_key_hash. SÓ service-role
--                     (RLS ligada SEM policy, igual a frases_nao_entendidas/
--                     cupons). Gerado/lido só no servidor.
--   fiscal_eventos  — um por envio: o vínculo OS <-> nota (status + payload +
--                     número/chave/links). Membro LÊ (status na OS; o payload só
--                     tem venda); ESCRITA só pelo servidor (service role) — a
--                     authenticated não recebe grant de insert/update/delete.
--
-- Isolamento: empresa_id em todas, RLS ligada (CLAUDE.md §4). As RPCs/rotas do
-- servidor repetem a checagem de papel (CLAUDE.md §13.2).

-- ===== Enums =====
create type fiscal_modo as enum ('push', 'pull', 'ambos');
create type fiscal_tipo_evento as enum ('emissao', 'cancelamento');
create type fiscal_status_evento as enum (
  'pendente', 'enviado', 'confirmado', 'erro', 'cancelado'
);

-- ===== fiscal_config (NÃO guarda segredo) =====
create table public.fiscal_config (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null unique references public.empresas (id) on delete cascade,
  ativo boolean not null default false,
  modo fiscal_modo not null default 'ambos',
  webhook_url text,
  -- parte VISÍVEL da API key (ex.: "kmb_ab12…") só pra exibir na tela; a chave
  -- inteira só é mostrada uma vez na geração e vive hasheada em fiscal_segredos.
  api_key_prefix text,
  -- dados do EMITENTE (a oficina) pra compor o pacote; não são segredos.
  cnpj text,
  inscricao_estadual text,
  inscricao_municipal text,
  regime_tributario text,
  endereco_cep text,
  endereco_logradouro text,
  endereco_numero text,
  endereco_bairro text,
  endereco_municipio text,
  endereco_uf text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.fiscal_config enable row level security;
grant select, insert, update, delete on public.fiscal_config to authenticated;
grant select, insert, update, delete on public.fiscal_config to service_role;

-- Membro lê (config não tem segredo; o funcionário precisa saber se está ativo
-- pra mostrar o botão "Enviar para nota fiscal"). Só GESTOR escreve.
create policy fiscal_config_select_membro on public.fiscal_config for select
  using (e_membro(empresa_id));
create policy fiscal_config_escreve_gestor on public.fiscal_config for all
  using (e_gestor(empresa_id)) with check (e_gestor(empresa_id));

create trigger trg_fiscal_config_atualizado_em
  before update on public.fiscal_config
  for each row execute function public.tocar_atualizado_em();

-- ===== fiscal_segredos (SÓ service-role) =====
create table public.fiscal_segredos (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  webhook_secret_hash text,
  api_key_hash text unique,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.fiscal_segredos enable row level security;
-- Sem policy => anon/authenticated não leem nem escrevem. Só a service role,
-- via grant abaixo, acessa (o servidor gera as chaves e autentica o pull/callback).
grant select, insert, update, delete on public.fiscal_segredos to service_role;

create trigger trg_fiscal_segredos_atualizado_em
  before update on public.fiscal_segredos
  for each row execute function public.tocar_atualizado_em();

-- ===== fiscal_eventos (vínculo OS <-> nota) =====
create table public.fiscal_eventos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  os_id uuid not null references public.ordens_servico (id) on delete cascade,
  tipo fiscal_tipo_evento not null default 'emissao',
  status fiscal_status_evento not null default 'pendente',
  payload jsonb,
  tentativas integer not null default 0,
  ultima_resposta text,
  numero_nota text,
  serie text,
  chave_acesso text,
  link_pdf text,
  link_xml text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

alter table public.fiscal_eventos enable row level security;
-- Membro LÊ (o payload só tem venda). ESCRITA fica só com a service role: a
-- authenticated recebe apenas SELECT, então não consegue inserir/alterar evento.
grant select on public.fiscal_eventos to authenticated;
grant select, insert, update, delete on public.fiscal_eventos to service_role;

create policy fiscal_eventos_select_membro on public.fiscal_eventos for select
  using (e_membro(empresa_id));

create trigger trg_fiscal_eventos_atualizado_em
  before update on public.fiscal_eventos
  for each row execute function public.tocar_atualizado_em();

-- ===== Índices =====
create index idx_fiscal_eventos_empresa on public.fiscal_eventos (empresa_id);
create index idx_fiscal_eventos_os on public.fiscal_eventos (os_id);
create index idx_fiscal_eventos_status on public.fiscal_eventos (status);

-- ===== Comentários =====
comment on table public.fiscal_config is
  'PLAN-9: config de integração fiscal por oficina (não-secreta). Membro lê, gestor escreve.';
comment on table public.fiscal_segredos is
  'PLAN-9: hashes do segredo do webhook e da API key. Só service role.';
comment on table public.fiscal_eventos is
  'PLAN-9: envios de OS ao sistema fiscal externo + retorno (número/chave/links). Membro lê, servidor escreve.';
