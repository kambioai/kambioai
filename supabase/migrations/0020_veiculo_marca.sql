-- 0020_veiculo_marca.sql — Coluna `marca` em veiculos (PLAN-3 Fase 6).
-- A IA de voz passa a extrair marca/modelo/ano/km falados; `ano` e `km` já
-- existiam (0001). Só faltava `marca`.

alter table veiculos add column if not exists marca text;
