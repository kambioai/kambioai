-- 0032_uso_ia_segundos.sql — PLAN-6 Fase 1 (custo real da IA).
--
-- Cada chamada de IA custa FRAÇÃO de centavo (tokens do LLM + segundos de áudio
-- do Whisper). Guardar um custo arredondado por linha zeraria o total do mês, e
-- a coluna `custo` (bigint, centavos) não comporta fração. Em vez disso
-- guardamos os INSUMOS e o admin calcula o custo do mês a partir dos agregados
-- (ver src/lib/ia/custo.ts). Os tokens já existem; aqui só adicionamos os
-- segundos de áudio. Aditiva e segura (default 0; linhas antigas ficam com 0).

alter table uso_ia
  add column if not exists segundos_audio int not null default 0;

comment on column uso_ia.custo is
  'DEPRECATED (PLAN-6 F1): o custo do mês é calculado no admin a partir de tokens + segundos_audio (cada chamada custa fração de centavo). Mantida por compatibilidade; fica 0.';
