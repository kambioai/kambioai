-- 0037_revogar_execute_anon_rpcs.sql — Defesa em profundidade (sem mudar comportamento).
--
-- Fecha os alertas 0028/0029 (anon_/authenticated_security_definer_function_executable)
-- para as RPCs reais. Elas JÁ checam auth.uid()/papel por dentro
-- (registrar_os/atualizar_os/entregar_os/mudar_status_os/salvar_variante_funcionario/
-- excluir_empresa exigem e_membro/e_patrao; historico_os devolve vazio sem sessão).
-- Mesmo assim, tirar o EXECUTE do `anon` impede que sejam sequer CHAMADAS por quem
-- não está logado — e fecha o único vetor real: `criar_empresa_onboarding` chamada
-- por um anônimo criaria uma empresa órfã (lixo/spam no banco). O app chama tudo como
-- `authenticated` (sessão do usuário) ou `service_role` (no servidor), então NADA quebra.
--
-- NÃO mexemos nos helpers de RLS (e_membro/e_patrao/e_gestor/e_gerente/
-- empresas_do_usuario): a avaliação da RLS os invoca e, sem sessão, eles já devolvem
-- false/vazio — revogar poderia virar "permission denied" em vez de resultado vazio.
-- (A 0035 deixou esses, e as funções só-trigger, de fora de propósito.)

begin;

-- registrar_os
revoke execute on function public.registrar_os(uuid, uuid, uuid, public.status_os, bigint, bigint, bigint, public.forma_pagamento, integer, public.origem_lancamento, text, jsonb) from anon, public;
grant  execute on function public.registrar_os(uuid, uuid, uuid, public.status_os, bigint, bigint, bigint, public.forma_pagamento, integer, public.origem_lancamento, text, jsonb) to authenticated, service_role;

-- atualizar_os
revoke execute on function public.atualizar_os(uuid, uuid, uuid, uuid, public.status_os, bigint, bigint, bigint, public.forma_pagamento, integer, jsonb) from anon, public;
grant  execute on function public.atualizar_os(uuid, uuid, uuid, uuid, public.status_os, bigint, bigint, bigint, public.forma_pagamento, integer, jsonb) to authenticated, service_role;

-- entregar_os
revoke execute on function public.entregar_os(uuid, public.forma_pagamento, integer) from anon, public;
grant  execute on function public.entregar_os(uuid, public.forma_pagamento, integer) to authenticated, service_role;

-- mudar_status_os
revoke execute on function public.mudar_status_os(uuid, public.status_os) from anon, public;
grant  execute on function public.mudar_status_os(uuid, public.status_os) to authenticated, service_role;

-- excluir_empresa
revoke execute on function public.excluir_empresa(uuid) from anon, public;
grant  execute on function public.excluir_empresa(uuid) to authenticated, service_role;

-- historico_os
revoke execute on function public.historico_os() from anon, public;
grant  execute on function public.historico_os() to authenticated, service_role;

-- criar_empresa_onboarding
revoke execute on function public.criar_empresa_onboarding(text, text, public.segmento, text) from anon, public;
grant  execute on function public.criar_empresa_onboarding(text, text, public.segmento, text) to authenticated, service_role;

-- salvar_variante_funcionario
revoke execute on function public.salvar_variante_funcionario(uuid, uuid, text, text, integer, integer, text, text, bigint, integer, integer) from anon, public;
grant  execute on function public.salvar_variante_funcionario(uuid, uuid, text, text, integer, integer, text, text, bigint, integer, integer) to authenticated, service_role;

commit;
