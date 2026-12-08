-- 0035_seguranca_hardening.sql — Auditoria de segurança (fechamento dos alertas).
--
-- Três ajustes, todos SEGUROS e sem mudança de comportamento do app:
--
-- 1) Remover as funções "demo" (entrar_como_patrao_demo / entrar_como_funcionario_demo).
--    Vieram da 0005, foram "substituídas pelo onboarding" (comentário da própria
--    0005) e NÃO são chamadas em nenhum lugar do app — só apareciam nos tipos
--    gerados. Pior: qualquer usuário logado podia se autoconceder PATRÃO da
--    empresa demo chamando a RPC direto. Como são código morto, dropamos.
--
-- 2) Tirar da API (PostgREST) as funções que só servem de TRIGGER. Elas estavam
--    com EXECUTE para anon/authenticated, aparecendo como /rpc/... Revogar o
--    EXECUTE NÃO afeta o disparo dos triggers (triggers rodam como dono da
--    tabela, não pelo privilégio de quem chama). Só fecha a porta de chamá-las
--    pela API. As RPCs de verdade (registrar_os, atualizar_os, historico_os,
--    excluir_empresa, salvar_variante_funcionario, criar_empresa_onboarding,
--    mudar_status_os, entregar_os) e os helpers de RLS (e_membro, e_patrao,
--    e_gestor, e_gerente, empresas_do_usuario) NÃO são tocados — o app e a RLS
--    dependem deles.
--
-- 3) Fixar o search_path de tocar_atualizado_em (único trigger que tinha ficado
--    com search_path mutável — alerta function_search_path_mutable).

begin;

-- ---------- 1) funções demo (código morto) ----------
drop function if exists public.entrar_como_patrao_demo();
drop function if exists public.entrar_como_funcionario_demo();

-- ---------- 2) funções só-trigger fora da API ----------
revoke all on function public.registrar_auditoria()        from public, anon, authenticated;
revoke all on function public.registrar_auditoria_empresa() from public, anon, authenticated;
revoke all on function public.bloquear_dia_fechado()        from public, anon, authenticated;
revoke all on function public.forcar_preco_catalogo()       from public, anon, authenticated;
revoke all on function public.tocar_atualizado_em()         from public, anon, authenticated;
revoke all on function public.rls_auto_enable()             from public, anon, authenticated;

-- ---------- 3) search_path do tocar_atualizado_em ----------
alter function public.tocar_atualizado_em() set search_path = public;

commit;
