-- 0051 — Nota Fiscal (PLAN-10 Fase 1): fundação multi-provedor.
--
-- A PLAN-9 entregou a integração ABERTA (webhook + API REST). A PLAN-10 acrescenta
-- um CONECTOR NATIVO (Bling, OAuth) SEM apagar nada: fiscal_config ganha a coluna
-- "provedor" (aberto = PLAN-9, o padrão; bling = conector nativo) e fiscal_segredos
-- ganha o token OAuth da Bling (CIFRADO, reversível — o servidor precisa dele em
-- claro pra chamar a API da Bling). Também cria clientes.cpf (destinatário da NF-e).
--
-- Aditiva e segura: default 'aberto' => toda oficina existente segue na Opção B,
-- e os testes/telas da PLAN-9 continuam idênticos.

-- ===== Provedor (aberto = PLAN-9 | bling = conector nativo) =====
create type fiscal_provedor as enum ('aberto', 'bling');

alter table public.fiscal_config
  add column if not exists provedor fiscal_provedor not null default 'aberto';

comment on column public.fiscal_config.provedor is
  'PLAN-10: canal de emissão. aberto = integração webhook/API (PLAN-9, fallback); bling = conector nativo OAuth.';

-- ===== Token OAuth da Bling (SÓ service-role, junto dos outros segredos) =====
-- Cifrado (AES-256-GCM, mesma cripto do webhook_secret_cifrado; ver
-- src/lib/fiscal/cripto.ts) porque o servidor precisa do token em claro pra
-- chamar a API da Bling. Nulos enquanto a oficina não conecta.
alter table public.fiscal_segredos
  add column if not exists bling_access_cifrado text,
  add column if not exists bling_refresh_cifrado text,
  add column if not exists bling_expira_em timestamptz;

comment on column public.fiscal_segredos.bling_access_cifrado is
  'PLAN-10: access token OAuth da Bling, cifrado. Decifrado só no servidor para chamar a API.';
comment on column public.fiscal_segredos.bling_refresh_cifrado is
  'PLAN-10: refresh token OAuth da Bling, cifrado. Renova o access token quando expira.';

-- ===== CPF/CNPJ do destinatário (a NF-e exige o documento do cliente) =====
alter table public.clientes
  add column if not exists cpf text;

comment on column public.clientes.cpf is
  'PLAN-10: CPF/CNPJ do cliente (destinatário da NF-e). Opcional — nem toda venda identifica o cliente.';
