-- 0055 — Segurança: a equipe só muda pelo servidor.
--
-- *** APLICAR DEPOIS de publicar o código desta mesma entrega. *** O app antigo
-- grava `membros` e `convites` com o login do usuário e pararia de funcionar.
--
-- Falha: as policies de `membros` e `convites` deixavam o patrão (e o gerente,
-- para funcionários) gravar direto pela API do Supabase, por fora das telas:
--   - reativar ou incluir gente sem passar pela cobrança do funcionário extra;
--   - criar convite com papel "patrao", que não conta como assento pago;
--   - esticar a validade de um convite ou reabrir um já usado.
--
-- Correção: o usuário logado só LÊ a equipe e pode CANCELAR convite. Incluir,
-- alterar e excluir ficam com o servidor, que confere papel, plano e cobrança.
-- As funções SECURITY DEFINER (onboarding, exclusão da oficina) não mudam.

begin;

revoke insert, update, delete on public.membros from public, anon, authenticated;
drop policy if exists membros_patrao_escreve on public.membros;
drop policy if exists membros_gerente_funcionario on public.membros;
-- A leitura continua pela policy membros_select.

revoke insert, update on public.convites from public, anon, authenticated;

-- Dono só nasce no onboarding; nunca por convite.
alter table public.convites drop constraint if exists convites_papel_equipe;
alter table public.convites add constraint convites_papel_equipe
  check (papel in ('funcionario', 'gerente'));

commit;
