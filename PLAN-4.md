# PLAN-4.md — Estoque por peça/aplicação (SKU) + recibo de entrega (Marco 5)

Quarta leva de trabalho do Kambio. Nasce de conversas do dono com **mecânicos**: a mesma peça do mesmo modelo tem **código e preço diferentes a cada ano** (às vezes por motor/versão). Mecânica, auto center e autoelétrica controlam isso por **SKU**; a maioria dos outros nichos não. O desafio é **dar esse controle sem matar o diferencial** — registrar OS/orçamento **por voz**, rápido, com PDF e números claros.

**Princípio que atravessa o plano inteiro:** a **IA nunca vê SKU**. Ela continua devolvendo só o **item genérico** + o **veículo**. Quem escolhe a variante/código/preço é o **servidor**, depois da IA, por dado determinístico (peça × veículo) — nunca por chute da IA. Com SKU **desligado**, o app é **idêntico** ao de hoje. Isso é o que garante que a voz **não quebra**.

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma dos planos anteriores (typecheck · lint · build · testes · segurança · 360px), com aprovação do dono **antes** do commit/merge.

---

## ⚠️ Decisões que mexem no CLAUDE.md — a confirmar na aprovação

Alteram modelo de dados, onboarding e documentos. O CLAUDE.md é atualizado **dentro da fase** que implementa cada um.

1. **Nova tabela `catalogo_variantes` (§5).** Filha de `catalogo_itens` (o "pai" genérico). Guarda **marca, modelo, ano_de/ano_ate, motor_versao (opcional), codigo, custo, preco, estoque, estoque_minimo** por aplicação. RLS por `empresa_id`; **view sem custo** pro funcionário; trigger de auditoria. → **Fase 1**.
2. **Nova coluna `empresas.sku_ativo` (boolean, default `false`) (§5/§5b).** É o liga/desliga do controle por SKU, **por oficina**. Default **desligado pra todos** (inclusive mecânica). → **Fase 1**.
3. **Segmentos novos no onboarding (§5b).** Ampliar a lista de `segmento` com os nichos que trabalham com veículo (sem repetir os existentes). O segmento define só o **padrão sugerido** do toggle; quem manda é o toggle. → **Fase 1**.
4. **Preço/custo/estoque do "pai" viram fallback genérico (§5).** Com SKU **ligado**, a variante manda; se não houver variante pro carro, cai no preço do item genérico (Caso 3). Com SKU **desligado**, o pai é o único (como hoje). Sem migração destrutiva — só semântica. → **Fase 1/2**.
5. **Recibo de entrega (documento novo).** PDF gerado **no servidor** quando a OS vira **Entregue/paga** — valores de venda + código da peça; **NUNCA** custo/taxa/lucro. NÃO é nota fiscal (sem SEFAZ), igual ao PDF de orçamento. → **Fase 4**.
6. **Código da peça nos PDFs (§ Identidade/§15).** Quando SKU ligado, o código sai como coluna no PDF de orçamento/OS **e** no recibo — sempre do lado de venda, nunca custo/lucro. → **Fase 4**.

---

## O que é "ter SKU" (pra não confundir)

- **Item genérico (pai):** "Pastilha de freio dianteira" + sinônimos. **É o que a IA casa.** Sempre existe.
- **Variante (filho, só com SKU ligado):** `marca + modelo + ano + (motor/versão)` → **código, custo, preço, estoque, mínimo**.
- **"Estar no catálogo" ≠ "ter saldo em estoque".** Quem compra a peça na autopeças na hora **não tem saldo** — a peça nasce e sai na **mesma OS**. Pode, opcionalmente, **salvar a variante** (reusar código/preço) com estoque 0.

---

## Ordem de prioridade (racional)

1. **Fundação primeiro, sem risco à voz:** modelo de dados + toggle + telas do catálogo/estoque — **Fase 1**.
2. **O coração (e o maior medo):** resolução de variante no Falar, isolando a IA do SKU — **Fase 2**.
3. **O perfil "compra sob demanda":** custo da peça entrando na OS pelos 3 caminhos — **Fase 3**.
4. **Documento de saída:** recibo de entrega + código nos PDFs — **Fase 4**.

---

# BLOCO 1 — Fundação (não encosta na voz)

## Fase 1 — Modelo de dados do SKU + toggle + telas de catálogo/estoque ✅
- **Branch**: `f4-01-sku-modelo` (+ SKU do funcionário em `f4-01b-sku-funcionario`)
- **Itens**:
  - **Migração**: tabela `catalogo_variantes` (`item_id` → `catalogo_itens`, `marca`, `modelo`, `ano_de`, `ano_ate`, `motor_versao` null, `codigo`, `custo`, `preco`, `estoque`, `estoque_minimo`, `empresa_id`, `criado_em`, `atualizado_em`). **RLS por empresa_id**; **view `vw_catalogo_variantes_funcionario`** sem `custo`; trigger de auditoria.
  - **Coluna `empresas.sku_ativo`** boolean default `false`.
  - **Segmentos**: ampliar a lista do onboarding com os nichos de veículo que faltam (mecânica carro, auto center, autoelétrica, diesel, ar-condicionado, etc.), sem duplicar os atuais. O segmento só pré-marca o padrão do toggle.
  - **Toggle no topo da seção Estoque**: *"Controlar peças por carro/ano (código, preço e estoque por aplicação)"*. Liga/desliga `sku_ativo`. **Ligado** → aparecem os campos de variante no cadastro/edição de item (aplicação + código + preço/custo/estoque por variante, com adicionar/editar/excluir variante). **Desligado** → somem; item fica com um preço/estoque (como hoje). Desligar **não apaga** variantes já cadastradas (só esconde).
  - **`ano_de`/`ano_ate`**: um único ano preenche os dois iguais; peça que cobre faixa (2012–2015) usa a faixa. A resolução casa `veiculo.ano` dentro de `[ano_de, ano_ate]`.
- **Técnica**: migração SQL versionada (Supabase CLI), tipos em `src/types/supabase.ts`, telas em React Hook Form + Zod. Nenhuma mudança no pipeline de voz nesta fase.
- **Onde**: `supabase/migrations/00XX_sku_variantes.sql`, `src/types/supabase.ts`, `src/app/(patrao)/estoque/*` (toggle + campos de variante), `src/lib/dados/*` (leitura de variantes + view do funcionário), CLAUDE.md §5/§5b.
- **Depende de**: nada (fundação).
- **Pronto quando**: o patrão liga o SKU no topo do Estoque e cadastra variantes (marca/modelo/ano/código/preço); desliga e some tudo sem perder dado; funcionário vê preço de venda da variante **sem custo**; teste de isolamento e de "funcionário sem custo" passam pras variantes.
- **Feito** (migrações **0022** e **0023**):
  - **0022**: `empresas.sku_ativo` (default desligado), tabela `catalogo_variantes` (RLS só-patrão + view `vw_catalogo_variantes_funcionario` sem custo + auditoria), `ano_de`/`ano_ate` (ano exato ou faixa), 4 segmentos novos (auto center, autoelétrica, mecânica diesel, ar-condicionado) com catálogo-modelo.
  - **Patrão**: toggle no topo do Estoque; ao editar um produto, seção "Peças por carro/ano" (adicionar/editar/excluir variante).
  - **Funcionário (1b, 0023)**: também cadastra/edita a peça por carro/ano (aplicação, código, **preço de venda**, estoque) — **nunca custo/lucro, não exclui, não liga/desliga o SKU**. Escrita pelo RPC `salvar_variante_funcionario` (SECURITY DEFINER): custo nasce 0 e é preservado na edição. CLAUDE.md §11 atualizado.
  - **Testes**: 4 novos (sku_ativo nasce false; isolamento de variantes; funcionário sem custo na view; funcionário grava pelo RPC sem tocar no custo).

---

# BLOCO 2 — O coração (a voz com SKU, sem quebrar a IA)

## Fase 2 — Resolução de variante no Falar ✅
- **Branch**: `f4-02-sku-voz` (+ ajustes `02b`–`02f`)
- **Itens**:
  - **A IA não muda.** O contexto do prompt continua levando **só os itens genéricos** (nome + sinônimos) — **nunca** as variantes. A saída da IA continua sendo item genérico + veículo (marca/modelo/ano da Fase 6 do PLAN-3).
  - **Passo novo no servidor** (só se `sku_ativo`): depois da IA, resolve a variante por `marca + modelo + ano`:
    - **1 variante** → usa; cartão mostra `peça · modelo/ano · (cód. X) · R$ preço`.
    - **Várias** (só diferem por motor/versão) → cartão mostra **um seletor rápido** ("Qual versão? 1.0 / 1.4"). Único caso que pergunta algo a mais.
    - **Zero** → **não trava**; cartão oferece 3 saídas: **usar preço genérico** (do pai) · **informar preço + salvar pro [carro] no catálogo** (cria a variante, código digitado/colado) · **deixar avulso** (só nesta OS).
  - **Ano ausente** (carro novo, não falado) → cartão pede o ano (é o que separa uma variante da outra). Se a placa já é cadastrada, usa o ano do veículo.
  - **Baixa de estoque da variante certa** na confirmação (dentro da transação OS + estoque + auditoria).
  - **SKU desligado** → caminho idêntico ao atual (um preço, um estoque, sem resolução).
- **Técnica**: lógica de resolução em `src/lib/` (servidor), reusando `processar` do `voz-core`; cartão de confirmação com o seletor de motor/versão e as 3 saídas do Caso 3. Zod valida tudo. Nada de SKU no prompt da IA.
- **Onde**: `src/server/voz-core.ts` (resolução pós-IA), `src/app/api/voz/*`, `src/components/cartao-confirmacao/*`, `src/lib/dados/*`.
- **Depende de**: Fase 1 (variantes + toggle) e Fase 6 do PLAN-3 (veículo na voz — pronta).
- **Pronto quando**: com SKU ligado, falar "pastilha dianteira desse Onix 2012" resolve a variante certa (ou pergunta só o motor quando ambíguo, ou cai no Caso 3 sem travar); baixa o estoque da variante; **com SKU desligado a voz se comporta exatamente como antes** (teste de regressão trava os dois lados); funcionário não recebe custo/lucro no cartão.
- **Feito** (migrações **0024**, **0025**, **0026**):
  - **Resolução no servidor** (`processar`): 1 variante resolve sozinho (mostra código/aplicação); várias → seletor de versão no cartão (trava "Cadastrar" até escolher); zero → preço padrão + aviso (não trava). A IA nunca vê SKU — contexto do prompt só com itens genéricos. Casamento tolerante de modelo/marca (Whisper erra "Onix"/"Onyx"). Placa sobe sem espaços internos.
  - **Baixa/estorno na variante certa**: `os_itens.variante_id` (0024) + `registrar_os` e `atualizar_os` (0025) baixam/estornam o estoque da variante.
  - **Editar OS/orçamento com variante** (os 2 perfis): detalhe mostra a peça (aplicação+código); o modal "Corrigir" (Pátio **e** Falar) tem **adicionar item** + **seletor de variante com busca**; salvar recalcula no servidor e o card atualiza na hora. Preview "Total da venda" ao vivo (recalc no servidor); campo manual de "Total (R$)" removido — total é sempre a soma dos itens.
  - **Funcionário muda status / entrega** via RPCs `SECURITY DEFINER` `mudar_status_os` e `entregar_os` (0026) — o UPDATE direto era barrado pela RLS (SELECT só-patrão); a entrega calcula a taxa por dentro (o funcionário não lê `taxas_pagamento`). Edição virou **Server Action** (`editarOS`) + `revalidatePath` pra a tela atualizar na hora.
  - **Testes**: resolução 1/vários/zero/sem-marca/escolha/SKU-off/funcionário (`sku-voz`), baixa e estorno da variante, placa sem espaço, status/entrega do funcionário.

---

# BLOCO 3 — Compra sob demanda

## Fase 3 — Custo da peça na OS (perfil que compra na autopeças) ✅
- **Branch**: `f4-03-compra-sob-demanda`
- **Itens**:
  - A peça entra **sempre na OS/orçamento pela fala**; o **custo** (o que pagou na autopeças) entra por **3 caminhos**, à escolha: (a) **na mesma fala** ("paguei 80 na peça"); (b) **editando a OS** depois (editor da Fase 4 do PLAN-3); (c) **compra avulsa** ("comprei a pastilha desse Onix por 80") amarrada à OS (intent `compra_estoque`).
  - **Funcionário pode informar o custo de peça que ELE comprou** (exceção já prevista no CLAUDE.md §11) — continua **sem ver** custo/lucro dos outros lançamentos nem o painel.
  - **Sem saldo de estoque** pra esse perfil: a peça nasce e sai na mesma OS; margem = preço − custo. Funciona **com ou sem SKU**.
  - Orçamento pode sair com preço estimado; a **edição da OS** acerta preço/custo quando ele sabe o valor real, antes de fechar.
- **Técnica**: estender o `voz-core`/editor pra custo de peça por item; reusar RPC `atualizar_os` (Fase 4 do PLAN-3); checagens de papel no servidor **e** no banco.
- **Onde**: `src/server/voz-core.ts`, `src/app/api/os/editar/*`, `src/components/cartao-confirmacao/*` + modal de edição, `src/lib/permissoes/*`.
- **Depende de**: Fase 2 (Caso 3 / "salvar no catálogo") e Fase 4 do PLAN-3 (editar OS).
- **Pronto quando**: o perfil "compra sob demanda" registra OS por voz com custo+preço sem pré-cadastrar nada; o custo entra pelos 3 caminhos; funcionário informa o custo da peça que comprou mas não vê lucro; margem sai certa no painel.
- **Feito** (sem migração — reusa `custo_avulso`/`os_itens.custo`):
  - **Campo "Paguei na peça R$" por item** no `ModalCorrigir` (voz **Corrigir** e **Editar** do Pátio), nos 2 perfis — jeito digitado de informar/corrigir o custo (caminho b); o custo pago sobrepõe o do catálogo só naquela OS.
  - **3 caminhos**: (a) fala (`custo_avulso`, prompt reforçado para "paguei X na peça"/"comprei por X"); (b) editor; (c) "comprei a peça por X" vira OS/orçamento com o custo.
  - **Funcionário informa o custo** (grava em `os_itens.custo`) mas **nunca vê custo/lucro**; preço falado por ele segue ignorado (§5 invariante 5). Margem (`preço − custo`) no servidor → painel. Sem saldo de estoque (peça nasce e sai na mesma OS). Campo morto `campoCustoPeca` removido. CLAUDE.md §11 atualizado.
  - **Testes**: 4 novos (patrão custo override + margem; peça avulsa; funcionário grava custo sem ver lucro; preço avulso do funcionário ignorado).

---

# BLOCO 4 — Documento de saída

## Fase 4 — Recibo de entrega + código nos PDFs ✅
- **Branch**: `f4-04-recibo-entrega`
- **Itens**:
  - **Recibo de entrega (novo)**: PDF gerado **no servidor** quando a OS vira **Entregue/paga** — logo · cliente · carro · itens (venda) · **código da peça** (quando SKU ligado) · forma de pagamento · total · data. **NUNCA** custo/taxa/lucro (o helper nem recebe). Funcionário também gera.
  - **Botão "Recibo de entrega"** no detalhe da OS e/ou no cartão do Pátio, **só quando status = entregue/paga**.
  - **Código no PDF de orçamento/OS** (os que já existem) como coluna opcional **quando SKU ligado** — sempre lado de venda.
  - Reusa o motor de PDF já corrigido (fontes da marca Inter + Space Grotesk); novo template/carimbo.
- **Técnica**: `@react-pdf/renderer` (já configurado em `serverExternalPackages` + fontes traçadas), nova rota/variação em `src/app/api/pdf/*`, helper puro de comprovante estendido com `codigo`.
- **Onde**: `src/lib/pdf/*` (novo documento + código opcional), `src/app/api/pdf/route.ts`, `src/components/patio/*` e detalhe da OS (botão condicionado ao status), CLAUDE.md §15.
- **Depende de**: Fase 1 (código da variante) e o PDF da Fase 7 do PLAN-3 (motor pronto).
- **Pronto quando**: ao entregar/pagar, sai o recibo com valores de venda + código; teste prova que **custo/taxa/lucro nunca aparecem**; o código só aparece quando SKU está ligado; funcionário gera o recibo.
- **Feito** (sem migração — reusa o motor de PDF e o código da variante):
  - **Código da peça nos PDFs** (orçamento/OS/recibo): cada item leva o código (variante/SKU) quando há — "cód. XXXX" sob o item, lado de venda; `montarComprovante` segue sem receber custo/taxa/lucro.
  - **Recibo de entrega**: mesmo motor de PDF com carimbo "RECIBO DE ENTREGA"; `montarComprovante` ganhou `tipo` (`orcamento`|`os`|`recibo`). `api/pdf` aceita `{ osId, recibo: true }` e só gera quando a OS está **entregue**.
  - **Botão "Recibo de entrega"** no detalhe da OS (os 2 perfis), só com status entregue; o funcionário também gera (lê pela view sem dinheiro). CLAUDE.md §15 atualizado.
  - **Testes**: comprovante (tipo recibo + código sem vazar custo/lucro) e `gerarPdfBuffer` do recibo (`%PDF`).

---

## Mapa de fases

| Fase | Branch | Foco | Tipo |
| --- | --- | --- | --- |
| 1 ✅ | `f4-01-sku-modelo` (+ 1b funcionário) | Tabela `catalogo_variantes` + `empresas.sku_ativo` + segmentos + toggle/telas no Estoque (patrão e funcionário, sem custo) + migrações 0022/0023 | 🧱 fundação |
| 2 ✅ | `f4-02-sku-voz` (+ 02b–02f) | Resolução de variante **no servidor** (IA nunca vê SKU) + cartão (1/vários/zero) + editar com variante (Pátio e Falar) + status/entrega do funcionário + migrações 0024/0025/0026 | ✨ coração |
| 3 ✅ | `f4-03-compra-sob-demanda` | Custo da peça na OS pelos 3 caminhos (fala/editor/compra); funcionário informa custo sem ver lucro; margem no painel | ✨ melhoria |
| 4 ✅ | `f4-04-recibo-entrega` | Recibo de entrega (PDF novo) + código nos PDFs | ✨ feature |

**PLAN-4 / Marco 5 — concluído** (todas as fases ✅).

---

## Pendência registrada para o fim (herdada dos planos anteriores)

Quando **todas as fases** (deste plano e dos anteriores) estiverem concluídas: **ligar a confirmação de e-mail** no Supabase (hoje desligada por decisão do dono) e **traduzir os templates** dela.

---

> Em dúvida sobre comportamento, o **PRD.md** vence no "o quê"; o **CLAUDE.md** detalha o "como". Este plano respeita os dois e só registra o que for novo.
