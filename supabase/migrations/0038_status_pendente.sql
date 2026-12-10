-- 0038_status_pendente.sql — PLAN-7 Fase 2.
-- Fim do "teste": o status que marca "empresa criada que ainda NÃO pagou" passa
-- a se chamar 'pendente'. Não há teste grátis (PLAN-2 Fase 4) — o nome "teste"
-- dava a entender um trial que não existe. O fluxo é o MESMO (empresa nasce
-- pendente e fica barrada no onboarding até assinar e pagar); só o nome muda.
-- As linhas existentes com 'teste' viram 'pendente' automaticamente (é o mesmo
-- valor do enum, renomeado).

alter type status_assinatura rename value 'teste' to 'pendente';
alter table empresas alter column status_assinatura set default 'pendente';
