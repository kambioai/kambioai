-- 0054 — Segurança: só o servidor mexe em plano, assinatura e isenção.
--
-- Falha: a policy `empresas_update` (0002) confere QUEM edita (o patrão), mas não
-- O QUE. Chamando a API do Supabase direto, por fora das telas, um patrão podia
-- gravar `isento`, `plano` ou `status_assinatura` na própria oficina e usar o
-- Kambio sem pagar. `empresas_insert` permitia criar uma oficina já isenta.
--
-- Correção: permissão por COLUNA. O usuário logado só grava o cadastro abaixo;
-- coluna nova já nasce fechada. Seguem funcionando: o webhook do Stripe e o
-- servidor (service role) e as funções SECURITY DEFINER, como a do onboarding,
-- que é o único caminho pra criar oficina.

begin;

revoke insert, update on public.empresas from public, anon, authenticated;

grant update (
  nome, cidade, segmento, segmento_livre,
  telefone, garantia_dias, garantia_texto, orcamento_validade_dias,
  sku_ativo, onboarding_completo
) on public.empresas to authenticated;

drop policy if exists empresas_insert on public.empresas;

commit;
