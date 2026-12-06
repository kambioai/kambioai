-- 0028_auditoria_empresa.sql — PLAN-5 Fase 4
-- Edição do cadastro da empresa (nome, cidade, segmento) pelo PATRÃO entra na
-- auditoria. A função genérica `registrar_auditoria` NÃO serve aqui: ela usa
-- `new.empresa_id`, coluna que a tabela `empresas` não tem (o id dela já é a
-- empresa). Por isso uma função dedicada, com empresa_id = id da própria linha.
--
-- Só dispara em UPDATE e só quando um campo cadastral muda — assim não polui a
-- auditoria com updates de cobrança (status_assinatura, stripe_*, onboarding).
-- Fora de INSERT/DELETE de propósito: o DELETE da empresa (ex.: limpeza de
-- testes / exclusão de conta) referenciaria a empresa já em remoção e estouraria
-- a FK de `auditoria.empresa_id`.

create or replace function public.registrar_auditoria_empresa()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.nome is distinct from old.nome
     or new.cidade is distinct from old.cidade
     or new.segmento is distinct from old.segmento
     or new.segmento_livre is distinct from old.segmento_livre then
    insert into auditoria (tabela, registro_id, antes, depois, autor_id, empresa_id)
    values ('empresas', new.id, to_jsonb(old), to_jsonb(new), auth.uid(), new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_auditoria_empresas on empresas;
create trigger trg_auditoria_empresas
  after update on empresas
  for each row execute function public.registrar_auditoria_empresa();
