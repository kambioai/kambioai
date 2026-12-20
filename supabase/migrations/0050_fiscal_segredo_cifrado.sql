-- 0050 — Nota Fiscal (PLAN-9 Fase 4): o segredo do webhook precisa ser REVERSÍVEL.
--
-- Na Fase 1 o segredo do webhook foi guardado como HASH — mas pra ASSINAR (HMAC)
-- o envio ao sistema da oficina o servidor precisa do segredo em claro. Troca o
-- hash por um valor CIFRADO (AES-256-GCM, chave derivada da service role key;
-- ver src/lib/fiscal/cripto.ts), decifrado só no servidor na hora de enviar.
--
-- A API key (autenticação de ENTRADA: pull/callback) continua como HASH —
-- comparamos hashes, nunca precisa reverter. Feature nova: nenhuma oficina tinha
-- segredo gerado em produção, então dropar a coluna antiga é seguro.

alter table public.fiscal_segredos
  drop column if exists webhook_secret_hash,
  add column if not exists webhook_secret_cifrado text;

comment on column public.fiscal_segredos.webhook_secret_cifrado is
  'PLAN-9: segredo do webhook cifrado (AES-256-GCM). Decifrado só no servidor para assinar (HMAC) os envios.';
