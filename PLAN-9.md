# PLAN-9 / Marco 10 — Nota Fiscal (integração aberta — Opção B)

Dar à oficina uma forma de **emitir nota fiscal** a partir do Kambio **sem o
Kambio virar emissor**. O Kambio **repassa** os dados de uma OS pronta — só
valores de venda — pro sistema fiscal que a própria oficina já usa (ou um
intermediário), num formato **aberto e documentado**; o sistema dela emite e
**devolve** o número/chave/PDF, que o Kambio guarda e mostra pro dono. A oficina
paga a emissão no sistema dela; o Kambio não cobra nada por nota nesta fase.

Guia técnico geral: **[CLAUDE.md](CLAUDE.md)**. Comportamento do produto:
**[PRD.md](PRD.md)**. Disciplina (como nos outros planos): **1 branch por fase**,
vistoria (typecheck · lint · build · testes) e **aprovação do dono antes do
commit/merge/push**.

---

## Por que assim (decisão estratégica)

No Brasil **não existe padrão universal** de nota fiscal: cada plataforma (Bling,
Omie, PlugNotas, Focus, Conta Azul…) tem API própria. "Integrar com qualquer
uma" nativamente é escrever um conector por plataforma — trabalho sem fim. Para
o MVP o dono escolheu o caminho **agnóstico**: o Kambio expõe um **cano de saída
aberto** (webhook + API REST) e quem quiser consome. Conectores nativos dos
sistemas mais usados e o Kambio-como-emissor ficam para **fases futuras**,
quando entrarem clientes de verdade.

## Correções de modelo (o que é verdade sobre nota fiscal)

- Nota só nasce de **serviço prestado / mercadoria saída** — na prática, **OS
  entregue**. **Orçamento nunca** gera nota.
- Uma oficina mistura **três documentos**: **NF-e** (peça), **NFC-e** (balcão) e
  **NFS-e** (serviço). Como `catalogo_itens.tipo` já separa `produto`/`servico`,
  o pacote enviado leva essa separação e o sistema externo roteia.
- **Cancelar** uma OS que já teve nota emitida é **ação fiscal** (tem prazo
  legal): o Kambio **avisa** o sistema externo (evento de cancelamento), não
  cancela sozinho.
- O **certificado digital A1 é por CNPJ** e vive **no sistema da oficina** — o
  Kambio não toca nele.

## Decisões aprovadas pelo dono (2026-12-19)
1. **Opção B (integração aberta)**: o Kambio repassa; a oficina emite no sistema dela.
2. **A oficina paga tudo** (a emissão corre na conta dela no sistema fiscal).
3. **Gatilho = botão manual** "Enviar para nota fiscal" na OS entregue (sem automático).
4. **Modo de integração: push + pull** (webhook e API REST) — os dois no MVP.
5. **Dados fiscais do emitente guardados no Kambio** (pacote auto-suficiente).
6. **Botão de envio disponível também ao funcionário** (igual ao PDF/recibo; o pacote não tem custo).
7. **Documentação da API dentro da tela Integrações** (logada) por ora; pública depois.
8. **Fora do MVP**: conectores nativos (Bling/Omie…) e Kambio-como-emissor-as-a-service.

## Princípios (do CLAUDE.md, valem aqui)
- **Multi-tenant**: toda tabela nova tem `empresa_id` + **RLS ligada**. `empresa_id` vem da sessão/da chave, **nunca** do corpo da requisição.
- **Dinheiro no servidor, em centavos**: o pacote é montado no servidor a partir dos valores já calculados da OS. A tela não calcula.
- **Nunca vaza custo/lucro**: o pacote carrega **só preço de venda** (igual ao `montarComprovante`). Nem funcionário, nem sistema externo recebem `custo`/`taxa`/`lucro`. **Testado.**
- **Segredos só no servidor**: webhook secret e API key ficam **hasheados** no banco, numa tabela **só service-role**, e **nunca** voltam pro navegador depois de criados.
- **Permissão em duas camadas**: banco (RLS) **e** servidor. Configurar a integração é **só patrão/gerente**.

---

## Modelo de dados (migração `0049`)

Três tabelas (os segredos ficam separados numa tabela só service-role):

**`fiscal_config`** — uma linha por oficina; **não guarda segredo** (só o
*prefixo* visível da API key). Membro lê (pra mostrar estado/botão); **gestor**
escreve.
`empresa_id` (único) · `ativo` · `modo` (`push`|`pull`|`ambos`) · `webhook_url` ·
`api_key_prefix` · dados do emitente (`cnpj`, `inscricao_estadual`,
`inscricao_municipal`, `regime_tributario`, endereço fiscal) · `criado_em` ·
`atualizado_em`.

**`fiscal_segredos`** — **só service-role** (RLS ligada sem policy, igual a
`frases_nao_entendidas`/`cupons`). `empresa_id` (PK) · `webhook_secret_hash` ·
`api_key_hash` (único, p/ autenticar o pull/callback) · carimbos. Gerado e lido
só pelo servidor (service role).

**`fiscal_eventos`** — um por envio; o vínculo OS ↔ nota. Membro lê (status na
OS); **escrita só pelo servidor** (service role) — authenticated não recebe grant
de insert/update. `empresa_id` · `os_id` · `tipo` (`emissao`|`cancelamento`) ·
`status` (`pendente`|`enviado`|`confirmado`|`erro`|`cancelado`) · `payload` (jsonb,
só venda) · `tentativas` · `ultima_resposta` · `numero_nota` · `serie` ·
`chave_acesso` · `link_pdf` · `link_xml` · carimbos.

Enums novos: `fiscal_modo`, `fiscal_tipo_evento`, `fiscal_status_evento`.

---

## Fluxo na tela (didático)

1. **Patrão/gerente** abre **Integrações → Nota Fiscal**, liga a integração,
   preenche os dados fiscais da oficina, informa a **URL do webhook** do sistema
   dela e **gera as chaves** (API key + segredo — mostradas uma única vez).
2. Numa **OS entregue**, qualquer perfil clica **"Enviar para nota fiscal"**. O
   servidor monta o pacote (só venda), grava o evento (`pendente`) e, no modo
   push, faz `POST` assinado (HMAC) no webhook da oficina.
3. O sistema da oficina **emite** a nota e chama de volta
   `POST /api/fiscal/v1/os/:id/retorno` (autenticado pela API key) com número,
   chave, PDF/XML e status. O Kambio grava e a **nota aparece na OS**.
4. **Cancelou** a OS com nota enviada → o Kambio dispara evento de
   `cancelamento` pro sistema externo.
5. Aviso na tela: **"isto envia os dados ao seu sistema; a emissão acontece lá."**

---

## Fases

### Fase 1 — Fundação de dados
- Migração **0049**: enums + as 3 tabelas + RLS + grants + índices + trigger `tocar_atualizado_em`.
- Tipos TS das 3 tabelas e enums em `src/types/supabase.ts`.
- Schemas **Zod** (`src/lib/validacao/fiscal.ts`): config do form e corpo do callback de retorno; constantes (regimes, modos).
- Sem UI ainda. Roda com a suíte de isolamento existente.

### Fase 2 — Pacote (lib pura + schema + testes)
- `src/lib/fiscal/payload.ts`: `montarPayloadFiscal(os, itens, empresa)` **puro**, só venda, separando `produto`/`servico`. Formato documentado.
- `tests/fiscal-payload.test.ts`: prova que o pacote **nunca** contém custo/taxa/lucro; separação produto/serviço; valores em centavos → reais corretos.

### Fase 3 — Tela de configuração
- Rota **Integrações → Nota Fiscal** (patrão/gerente). Form RHF+Zod: ligar/desligar, modo, dados fiscais, **gerar/rotacionar** API key e segredo (mostrados 1x), botão **"enviar teste"**.
- Server Action `salvarConfigFiscal` (service role + checagem de **gestor** no servidor; grava segredos hasheados).
- Estados vazio/carregando/erro, 360px, pt-BR. Escondida do funcionário.

### Fase 4 — Envio (push) + evento + cancelamento
- Botão **"Enviar para nota fiscal"** no detalhe da OS entregue (os 3 perfis).
- Route Handler `api/fiscal/enviar`: monta pacote, grava `fiscal_eventos`, `POST` assinado (HMAC) no webhook, trata erro/reenvio (best-effort).
- Gatilho de **cancelamento** ao cancelar OS já enviada.

### Fase 5 — API pública (pull) + retorno (callback)
- `GET /api/fiscal/v1/os/:id` e `GET /api/fiscal/v1/pendentes` (auth por API key).
- `POST /api/fiscal/v1/os/:id/retorno` (grava número/chave/links/status).
- Rate limiting, validação Zod, isolamento pela empresa da chave.

### Fase 6 — Visão do dono + documentação
- Card **"Nota fiscal"** na OS (status, número, links PDF/XML).
- Página de **documentação da API** dentro de Integrações (endpoints, formato do pacote, HMAC, exemplos curl).

### Fase 7 — Fecho
- Testes: isolamento, pacote sem custo, auth da API key, HMAC, schema do callback, cancelamento.
- Atualizar **CLAUDE.md** (tirar "nota fiscal" do *Fora do MVP*; documentar a feature), **PRD.md** e a **Política de Privacidade** (envio de dados a terceiro configurado pela oficina). Nota do Obsidian.

---

## Fora do escopo (desta feature)
- Conectores **nativos** (Bling, Omie, Tiny…) — sob demanda, quando entrarem clientes.
- Kambio **emissor-as-a-service** (certificado, cobrança por nota) — fase futura.
- Cancelamento automático de nota pelo Kambio (ele só **avisa**).
- Upload/gestão de certificado digital (vive no sistema da oficina).

## Migrações previstas
- **0049** — enums + `fiscal_config` + `fiscal_segredos` + `fiscal_eventos` + RLS/grants/índices (Fase 1).
