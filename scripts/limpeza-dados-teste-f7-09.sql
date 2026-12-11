-- scripts/limpeza-dados-teste-f7-09.sql
-- PLAN-7 Fase 9 — Limpeza dos dados de teste no Supabase (OPERAÇÃO DESTRUTIVA).
--
-- Objetivo (PLAN-7.md §Fase 9): apagar as empresas de teste/órfãs, deixando no
-- banco só a conta de CORTESIA ("oficina do zayia") + a oficina REAL de cliente
-- ("isaias motos"). Nada de cliente real é apagado.
--
-- COMO FOI DECIDIDA A LISTA (regra `empresaReal` de src/lib/dados/admin.ts):
--   real  = tem patrão ativo  E  (tem stripe_customer_id  OU  isento = true)
-- Tudo que NÃO é real é teste/órfã e entra na limpeza. Levantado por consulta
-- só-leitura em 2026-12-11 (12 empresas no total → 2 reais, 10 de teste).
--
-- IMPORTANTE:
--  1) Todas as 17 tabelas-filha de `empresas` têm FK `on delete cascade`
--     (membros, veiculos, clientes, catalogo_itens, catalogo_variantes,
--      ordens_servico, os_itens, movimentos_estoque, custos_fixos,
--      taxas_pagamento, fechamentos, lembretes, push_inscricoes, auditoria,
--      uso_ia, convites, frases_nao_entendidas). Apagar a empresa limpa tudo.
--  2) NÃO há usuário `auth.users` órfão: os 6 logins existentes são o ADMIN
--     (dono) + os 5 membros das duas empresas reais. Nenhuma empresa de teste
--     tem membro, então este delete NÃO toca em nenhum login. (Mantido o bloco
--     de conferência no fim pra provar que continua assim.)
--  3) O trigger `registrar_auditoria()` dispara no DELETE de `ordens_servico`,
--     `catalogo_itens` e `catalogo_variantes` e tenta gravar em `auditoria`
--     apontando pra uma empresa que o cascade já está apagando -> viola a FK
--     `auditoria_empresa_id_fkey`. Por isso DESLIGAMOS esses 3 triggers durante
--     o delete (transacional: rollback os religa). Não cria lixo de auditoria
--     pra dados que estão sendo apagados de qualquer jeito.
--  4) Rode no SQL Editor do Supabase (projeto kambioai / yfxwptsvravwgnloygfr).
--     Está tudo em UMA transação: confira o resultado do passo DEPOIS antes de
--     dar COMMIT. Se algo estranhar, dê ROLLBACK.

begin;

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 1 — guarda de segurança: as duas empresas reais TÊM que sobreviver.
-- Se algum id abaixo não existir mais, o script aborta (não apaga nada).
-- ───────────────────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from empresas where id = '90195a61-52e4-43c2-a487-7e54bf811f7a') then
    raise exception 'ABORT: "oficina do zayia" (cortesia) não encontrada — confira a lista antes de rodar.';
  end if;
  if not exists (select 1 from empresas where id = 'ed76f977-60c3-4e15-8bf0-e267b8610b2c') then
    raise exception 'ABORT: "isaias motos" (cliente real) não encontrada — confira a lista antes de rodar.';
  end if;
end $$;

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 2 — ANTES: foto do que existe hoje (pra comparar no fim).
-- ───────────────────────────────────────────────────────────────────────────
select 'ANTES' as momento,
       (select count(*) from empresas)        as empresas,
       (select count(*) from membros)         as membros,
       (select count(*) from ordens_servico)  as oss,
       (select count(*) from auth.users)      as usuarios;

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 2b — desliga os triggers de auditoria (ver nota 3 no cabeçalho).
-- ───────────────────────────────────────────────────────────────────────────
alter table ordens_servico     disable trigger trg_auditoria_os;
alter table catalogo_itens     disable trigger trg_auditoria_catalogo;
alter table catalogo_variantes disable trigger trg_auditoria_variantes;

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 3 — apaga as 10 empresas de teste/órfãs (cascade limpa o resto).
-- Lista explícita por id (não por "nome = teste") pra não errar o alvo.
--   14d52760  OFICINA PICUDO    (pendente, sem stripe, 0 membros)
--   7fd0cbea  teste [estetica]  (0 membros)
--   9ca98ae0  oficina da gaby   (0 membros)
--   3728cb1e  oficina gabriela  (0 membros)
--   51ca136a  teste [mecanica]  (0 membros)
--   a93ee31c  Oficina picão     (pendente, sem stripe, 0 membros)
--   3d258850  teste [funilaria] (0 membros)
--   87ba4f12  teste [outro]     (0 membros)
--   346257ad  Teste [outro]     (0 membros)
--   8cf64744  Khayanmotos       (0 membros; 2 OS entregues órfãs — ninguém acessa)
-- ───────────────────────────────────────────────────────────────────────────
delete from empresas
where id in (
  '14d52760-482d-415b-9846-1515e2c501a7', -- OFICINA PICUDO
  '7fd0cbea-b321-489a-aadc-8377bf236b80', -- teste (estetica)
  '9ca98ae0-e47c-4c27-8ee9-0040be866a61', -- oficina da gaby
  '3728cb1e-4738-4adb-9293-1dc4f5262c7f', -- oficina gabriela
  '51ca136a-e40d-4c1f-afec-3f483868396c', -- teste (mecanica)
  'a93ee31c-7cd8-404b-8e7e-5e9e4d473a91', -- Oficina picão
  '3d258850-588a-4548-a94b-074ec167c5d1', -- teste (funilaria)
  '87ba4f12-fc44-430a-964a-6aa32194489f', -- teste (outro)
  '346257ad-49f4-48c6-b277-d65e539e764c', -- Teste (outro)
  '8cf64744-a930-43e8-a254-0ee260b6d7dc'  -- Khayanmotos
);

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 3b — religa os triggers de auditoria.
-- ───────────────────────────────────────────────────────────────────────────
alter table ordens_servico     enable trigger trg_auditoria_os;
alter table catalogo_itens     enable trigger trg_auditoria_catalogo;
alter table catalogo_variantes enable trigger trg_auditoria_variantes;

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 4 — (defensivo) apaga QUALQUER auth.users que tenha ficado órfão
-- (nenhum membro e não é admin). Hoje isso apaga ZERO linhas — os 6 logins
-- estão todos ligados às empresas reais ou são o admin. Fica como rede de
-- segurança idempotente.
-- ───────────────────────────────────────────────────────────────────────────
delete from auth.users u
where not exists (select 1 from membros m where m.usuario_id = u.id)
  and not exists (select 1 from admins  a where a.usuario_id = u.id);

-- ───────────────────────────────────────────────────────────────────────────
-- PASSO 5 — DEPOIS: confere o estado final. Esperado:
--   empresas = 2  (oficina do zayia + isaias motos)
--   usuarios = 6  (admin + 5 membros)  → NENHUM login apagado
--   as 51 OS da "oficina do zayia" intactas.
-- ───────────────────────────────────────────────────────────────────────────
select 'DEPOIS' as momento,
       (select count(*) from empresas)       as empresas,
       (select count(*) from membros)        as membros,
       (select count(*) from ordens_servico) as oss,
       (select count(*) from auth.users)     as usuarios;

select e.nome, e.isento, e.status_assinatura,
       (select count(*) from ordens_servico o where o.empresa_id = e.id) as oss
from empresas e
order by e.criado_em;

-- Se o PASSO 5 mostrar 2 empresas (zayia + isaias motos) e 6 usuários, deu certo:
--   COMMIT;
-- Se algo estranhar:
--   ROLLBACK;
commit;
