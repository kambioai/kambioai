-- PLAN-7 Fase 8 — Comunicado só aparece pra quem JÁ era usuário no envio.
--
-- Um comunicado enviado não deve aparecer pra quem criou a conta DEPOIS do
-- envio (patrão, funcionário ou gerente). A RLS (migração 0018) é quem entrega
-- o aviso ao sino (listarAvisos lê com a chave do usuário), então a regra mora
-- aqui: só vê quem foi criado em `membros` ATÉ a data de envio do comunicado.
--
-- Ao REENVIAR (Server Action reenviarComunicado), o `enviado_em` vira agora →
-- um usuário criado depois do 1º envio passa a ver (criado_em <= novo enviado_em).
--
-- Mantém a política `comunicados_select_membro` da 0018 e só troca a expressão
-- USING (ALTER POLICY, sem drop) — acrescenta a checagem de data de envio.

alter policy "comunicados_select_membro" on comunicados
  using (
    status = 'enviado'
    and comunicados.enviado_em is not null
    and exists (
      select 1
      from membros m
      join empresas e on e.id = m.empresa_id
      where m.usuario_id = auth.uid()
        and m.ativo = true
        and m.criado_em <= comunicados.enviado_em
        and (
          comunicados.publico = 'todas'
          or comunicados.publico = e.plano::text
          or comunicados.publico = e.segmento::text
        )
    )
  );
