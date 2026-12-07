-- 0030_gerente_enum.sql — PLAN-5 Fase 6 (parte 1 de 2): o valor do enum.
--
-- O terceiro papel, `gerente`, entra AQUI sozinho. Motivo: no Postgres um valor
-- novo de enum (`ALTER TYPE ... ADD VALUE`) NÃO pode ser USADO na mesma
-- transação em que é criado. As funções/políticas da Fase 6 referenciam o
-- literal 'gerente' (em e_gestor/e_gerente), então elas ficam na migração
-- SEGUINTE (0031_gerente.sql). Aplique esta PRIMEIRO, depois a 0031 — cada uma
-- no seu próprio "Run" do editor SQL (não as cole juntas: vira uma transação só
-- e o banco recusa com "unsafe use of new value").
--
-- O gerente é um "quase-patrão": vê dinheiro (lucro, custo, painel, fechamento,
-- catálogo, estoque, histórico) e gerencia FUNCIONÁRIOS, mas NÃO mexe em
-- assinatura/cobrança, NÃO exclui a empresa, NÃO cria/remove outros gerentes e
-- NÃO edita custos fixos/taxas (só vê). Tudo isso é garantido na 0031.

alter type papel add value if not exists 'gerente';
