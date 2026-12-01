-- 0018_comunicados_leitura_membro.sql — PLAN-2 Fase 7 (M2.4, sino de avisos).
-- Até aqui só a service role (admin) acessava `comunicados`. O sino no topo do
-- app precisa que o patrão/funcionário leiam os avisos ENVIADOS direcionados à
-- oficina deles. Mantém o isolamento: cada membro só vê comunicado 'enviado'
-- cujo público casa com a empresa dele ('todas', o plano ou o segmento).
-- Não revela rascunhos nem comunicados de outro público.

grant select on comunicados to authenticated;

drop policy if exists "comunicados_select_membro" on comunicados;
create policy "comunicados_select_membro" on comunicados
  for select to authenticated using (
    status = 'enviado'
    and exists (
      select 1
      from membros m
      join empresas e on e.id = m.empresa_id
      where m.usuario_id = auth.uid()
        and m.ativo = true
        and (
          comunicados.publico = 'todas'
          or comunicados.publico = e.plano::text
          or comunicados.publico = e.segmento::text
        )
    )
  );
