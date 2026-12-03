-- 0021_logo_oficina.sql — Logo da oficina (PLAN-3 Fase 7).
-- Guarda o caminho no Storage em `empresas.logo_path` e cria um bucket PÚBLICO
-- `logos`. A logo não é dado sensível (vai no PDF que o cliente leva); a ESCRITA
-- passa por uma rota de servidor (service role) que confere o membro — por isso
-- não há policies de objeto, e a leitura é pela URL pública.

alter table empresas add column if not exists logo_path text;

insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do nothing;
