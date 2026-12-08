-- 0036_performance_indices_rls.sql — Auditoria de performance (sem mudar comportamento).
--
-- Dois grupos de ajuste, ambos SEGUROS:
--
-- A) Índices para as foreign keys que estavam sem cobertura (alerta
--    unindexed_foreign_keys). São aditivos: só aceleram joins/filtros e os
--    DELETE em cascata. Nenhum dado muda. `if not exists` deixa reaplicável.
--
-- B) Reescrever as policies que chamavam auth.uid() diretamente para usar
--    (select auth.uid()) — alerta auth_rls_initplan. Isso faz o Postgres
--    avaliar o auth.uid() UMA vez por query em vez de uma vez por linha.
--    As expressões são LOGICAMENTE IDÊNTICAS às atuais: nenhuma regra de
--    permissão muda, só a performance em escala. Feito dentro de uma
--    transação (drop+create juntos), sem janela de exposição.

begin;

-- ===================== A) índices de foreign key =====================
create index if not exists idx_chamados_empresa          on public.chamados(empresa_id);
create index if not exists idx_comunicados_criado_por     on public.comunicados(criado_por);
create index if not exists idx_convites_criado_por        on public.convites(criado_por);
create index if not exists idx_convites_usado_por         on public.convites(usado_por);
create index if not exists idx_fechamentos_autor          on public.fechamentos(autor_id);
create index if not exists idx_mov_estoque_autor          on public.movimentos_estoque(autor_id);
create index if not exists idx_os_autor                   on public.ordens_servico(autor_id);
create index if not exists idx_os_cliente                 on public.ordens_servico(cliente_id);
create index if not exists idx_os_itens_item              on public.os_itens(item_id);
create index if not exists idx_push_usuario               on public.push_inscricoes(usuario_id);
create index if not exists idx_suporte_acessos_admin      on public.suporte_acessos(admin_id);
create index if not exists idx_veiculos_cliente           on public.veiculos(cliente_id);

-- ===================== B) policies: (select auth.uid()) =====================

-- empresas: qualquer usuário logado pode criar a própria empresa (onboarding)
drop policy if exists empresas_insert on public.empresas;
create policy empresas_insert on public.empresas
  for insert
  with check ((select auth.uid()) is not null);

-- push_inscricoes: cada um mexe só na própria inscrição, dentro da empresa dele
drop policy if exists push_propria on public.push_inscricoes;
create policy push_propria on public.push_inscricoes
  for all
  using  (usuario_id = (select auth.uid()) and e_membro(empresa_id))
  with check (usuario_id = (select auth.uid()) and e_membro(empresa_id));

-- admins: cada admin lê só a própria linha
drop policy if exists admins_self on public.admins;
create policy admins_self on public.admins
  for select
  using (usuario_id = (select auth.uid()));

-- comunicados: membro ativo vê comunicados enviados para o público dele
drop policy if exists comunicados_select_membro on public.comunicados;
create policy comunicados_select_membro on public.comunicados
  for select
  using (
    status = 'enviado'
    and exists (
      select 1
      from membros m
      join empresas e on e.id = m.empresa_id
      where m.usuario_id = (select auth.uid())
        and m.ativo = true
        and (
          comunicados.publico = 'todas'
          or comunicados.publico = e.plano::text
          or comunicados.publico = e.segmento::text
        )
    )
  );

-- ordens_servico: gestor edita qualquer OS; funcionário só as próprias
drop policy if exists os_update on public.ordens_servico;
create policy os_update on public.ordens_servico
  for update
  using  (e_gestor(empresa_id) or (e_membro(empresa_id) and autor_id = (select auth.uid())))
  with check (e_gestor(empresa_id) or (e_membro(empresa_id) and autor_id = (select auth.uid())));

commit;
