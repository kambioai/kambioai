# PLAN-8 / Marco 9 — Importação de estoque por planilha

Permitir que uma oficina migre o catálogo/estoque de outro sistema subindo uma
**planilha CSV**, em vez de cadastrar item por item. Reduz a maior fricção de
adoção. Decisão do dono: **só planilha** nesta fase — a ideia de câmera/código
de barras foi **descartada**.

Guia técnico geral: **[CLAUDE.md](CLAUDE.md)**. Comportamento do produto:
**[PRD.md](PRD.md)**. Disciplina (como nos outros planos): **1 branch por fase**,
vistoria (typecheck · lint · build · testes) e **aprovação do dono antes do
commit/merge**.

---

## Decisões aprovadas pelo dono (2026-12-16)
1. **Só CSV** nesta fase (XLSX fica pra depois).
2. **Item que já existe → ignora e avisa** (não sobrescreve).
3. **Limite de ~2.000 linhas** por arquivo.
4. Importação é **só do patrão/gerente** (a planilha tem custo; funcionário nunca vê custo).
5. Câmera/código de barras: **fora de escopo**.

## Princípios (do CLAUDE.md, valem aqui)
- **Dinheiro em centavos**, cálculo no servidor. A planilha traz "45,90"; o servidor converte.
- **empresa_id vem da sessão**, nunca da planilha (isolamento/RLS).
- **Nada salva sem o cartão de confirmação** → a importação tem uma **prévia obrigatória** antes de gravar.
- Permissão no banco (RLS) **e** repetida no servidor.
- Tudo em **pt-BR**, erros em linguagem de dono de oficina.

---

## As duas planilhas-modelo (CSV)

**Modelo A — produtos e serviços simples:**
```
nome;tipo;custo;preco;estoque;estoque_minimo
Pastilha de freio dianteira;produto;45,00;90,00;10;2
Óleo 5W30 (litro);produto;22,00;45,00;30;6
Troca de óleo;servico;0;50,00;;
```

**Modelo B — peças por carro/ano (variantes/SKU):**
```
produto;tipo;marca;modelo;ano_de;ano_ate;motor;codigo;custo;preco;estoque;estoque_minimo
Pastilha de freio;produto;Bosch;Gol;2010;2016;1.0;BB1234;45,00;90,00;10;2
Pastilha de freio;produto;Bosch;Onix;2017;2023;1.4;BB5678;50,00;95,00;8;2
```
- Linhas com o mesmo **produto** viram variantes do mesmo item.
- O cabeçalho `motor` mapeia para a coluna real `motor_versao`.
- `marca` e `modelo` são **obrigatórios** na variante (NOT NULL no banco).
- Importar o Modelo B **liga o controle por peça/ano** (`empresas.sku_ativo`) da oficina, com aviso.

### Tolerância de formato (o que deixa "simplesmente funcionar")
- Separador detectado automaticamente: `;` **ou** `,`.
- Dinheiro: aceita `45,90`, `45.90`, `45`, `R$ 45,90`, com ponto de milhar. **Padrão BR: a vírgula é o centavo.**
- Cabeçalho tolerante a acento e maiúscula/minúscula; casa por **nome da coluna** (a ordem do modelo é o guia).
- `tipo` vazio assume `produto`; `servico` ignora as colunas de estoque.

---

## Regras de validação (no servidor)
- `nome`/`produto` vazio → erro na linha.
- `tipo` preenchido e diferente de `produto`/`servico` → erro.
- `preco` vazio ou não-numérico → erro. `custo` vazio → 0.
- `estoque`/`estoque_minimo` vazios → 0 (serviço sempre 0).
- Variante (Modelo B): `marca`/`modelo` vazios → erro; `ano_de`/`ano_ate` não-numéricos → erro; `codigo` opcional.
- **Item repetido** (mesmo nome já no catálogo da empresa) → **ignora e reporta** ("já existe, pulei").
- Acima de **2.000 linhas** → recusa o arquivo com aviso.
- Erros são coletados **por linha** e mostrados na prévia; **a importação nunca grava pela metade** (transação).

---

## Fluxo na tela (didático)
Tela **Estoque** → botão **"Importar planilha"** (só patrão/gerente) abre uma folha com 4 passos:
1. **Baixar modelo** → dois botões (produtos simples / peças por carro-ano), já com exemplos preenchidos.
2. **Preencher** → quadro curto explicando cada coluna + "não mude o nome das colunas".
3. **Subir o arquivo**.
4. **Conferir antes de salvar (prévia)** → "42 itens prontos · 3 com problema", lista dos itens e **erros por linha**; só grava ao clicar em **"Cadastrar os 42 itens"**.
Depois: aviso "42 cadastrados · 3 ignorados (veja quais)" + estoque atualizado + link "baixar relatório de erros".

---

## Fases

### Fase 1 — Fundação (lib pura + modelos + testes)
- `src/lib/importacao/` : parser de CSV (detecta separador, respeita aspas), normalizadores (dinheiro→centavos, inteiros, cabeçalho sem acento), detecção do modelo (A/B), agrupamento de variantes por produto, coleta de erros por linha. **Tudo PURO e testável, sem tocar banco/tela.**
- `public/modelos/` : os dois CSV de exemplo pra download.
- `tests/importacao.test.ts` : CSV bom, com erros, variantes agrupadas, dinheiro em vírgula/ponto/R$, separador `;`/`,`, acento no cabeçalho, limite de linhas.

### Fase 2 — Gravação (transação + servidor + permissão)
- RPC transacional (migração nova, ex. **0046**) `importar_catalogo(jsonb)`: insere itens + variantes + estoque inicial + auditoria, pula repetidos, liga `sku_ativo` se houver variante. Atômica.
- Rota/Server Action de **confirmação** (recebe os itens já validados) — checa **gestor** no servidor + RLS.
- Teste de integração: importa e confere no banco (isolamento por empresa; funcionário barrado).

### Fase 3 — Tela
- Folha "Importar planilha" na Estoque: download dos modelos, upload, **prévia** com erros por linha, confirmação, estados vazio/carregando/erro. Escondida do funcionário.

### Fase 4 — Acabamentos
- Relatório de erros pra baixar, mensagens finais, teste de ponta a ponta, textos revisados. Documentar na nota do Obsidian.

---

## Fora do escopo (desta fase)
- XLSX (só CSV por ora).
- **Atualizar** itens existentes pela planilha (repetido é ignorado).
- Importar por voz ou **câmera/código de barras** (descartado).
- "Desfazer" o lote inteiro com um clique (a prévia é a rede de segurança).

## Migrações previstas
- **0046** — RPC `importar_catalogo` (Fase 2).
