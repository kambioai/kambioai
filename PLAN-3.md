# PLAN-3.md — Melhorias pós-MVP (Marco 4)

Terceira leva de trabalho do Kambio: **bugs e melhorias** levantados no documento "Melhorias 2" do dono, com foco em **estabilizar a voz**, deixar o **Pátio** redondo e preparar o produto **pra vender** (senha forte, PDF de orçamento). Mesma disciplina dos planos anteriores: fases testáveis, **uma branch por fase**, **Portaria de Vistoria** no fim, aprovação do dono **antes** do commit/merge.

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma dos planos anteriores (typecheck · lint · build · testes · segurança · 360px).

> Cada item referencia a numeração da **lista "Melhorias 2"** do dono, pra rastreio.

---

## ⚠️ Decisões que mexem no CLAUDE.md — a confirmar na aprovação

Itens que alteram modelo de dados, stack ou identidade visual. O CLAUDE.md é atualizado **dentro da fase** que implementa cada um (como fizemos no PLAN-2):

1. **Tag de status com cor de estado (§9/§10).** `entregue` = **verde** (`confirmado`), `cancelado` = **vermelho** (`erro`), demais = cinza. O CLAUDE.md §9 diz "vermelho nunca é cor de **marca**" — aqui o vermelho é **cor de estado** (já existe o token `erro`), não de marca. Sem conflito; só registrar. → **Fase 3**.
2. **Nova coluna `marca` em `veiculos` (§5).** Hoje há `modelo`, `ano`, `cor`, `km` — falta `marca`. Precisa migração. → **Fase 6**.
3. **Política de senha forte (§13).** Mínimo 8 caracteres com **1 maiúscula + 1 número + 1 caractere especial**, validada no app **e** no servidor. Nova convenção de segurança. → **Fase 2**.
4. **Logo da oficina no Supabase Storage (§2/§5).** Bucket `logos` com RLS por `empresa_id`; `empresas.logo_path`. Primeiro uso de Storage no projeto. → **Fase 7**.
5. **"Últimos lançamentos" removido do Pátio (§10).** Reverte parte da Fase 7 do PLAN-2 (que tinha movido o bloco pro Pátio). → **Fase 3**.
6. **PDF de orçamento/OS (feature nova).** NÃO é nota fiscal (sem SEFAZ/fiscal) — é um comprovante visual pro cliente, então **não** cai no "nota fiscal — fora do MVP" do §15. → **Fase 7**.

## Reclassificações (bug vs melhoria)

- **#6** (IA não interpreta / "não entendi") → **BUG crítico**. Trava o diferencial do produto. Prioridade máxima.
- **#3** (não aparece "Registrado por {nome}") → **BUG**. O componente do Pátio já renderiza o autor (`abas-patio.tsx`), mas a página não preenche o campo `autor`. É fix de dados, não feature.
- **#1, #2, #3.1, #3.2, #3.3, #3.4, #3.5, #4, #5** → **melhorias**.

## Ordem de prioridade (racional)

1. **Bug que trava o uso primeiro:** a voz (#6) é o coração do produto — vai na **Fase 1**.
2. **Segurança antes de vender:** senha forte (#2) é rápido, isolado e importante pra lançar — **Fase 2**.
3. **Pátio redondo** (bugs + UI juntos): autor, data, cores, filtro, limpeza — **Fase 3**.
4. **Editar OS/Orçamento** (feature maior, reusa o editor da voz) — **Fase 4**.
5. **Painel: meta de lucro** (#1) — **Fase 5**.
6. **Voz ganha marca/ano/km** (#4) — só depois da voz estável (Fase 1) — **Fase 6**.
7. **PDF + logo** (#5) — aditivo, por último — **Fase 7**.

---

# BLOCO 1 — Bug crítico (a voz tem que parar de quebrar)

## Fase 1 — Voz: estabilizar a interpretação DE VEZ (bug #6) ✅
- **Branch**: `f3-01-voz-estavel`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. **3 causas reais, não "a IA":** (1) o `route.ts` mascarava TODA falha como "não entendi" (por isso o funcionário só via isso) → agora propaga a mensagem segura real (silêncio/mic); (2) a IA era obrigada a **ecoar a transcrição** no JSON (que o servidor descartava) — com `reasoning_effort: low` isso fazia perder placa OU itens e truncar em frase longa → **removida do schema de saída** (`max_completion_tokens` + a IA foca em extrair); (3) captura sem guarda de **contexto seguro** (mic só em https) nem de **áudio vazio**, e sem escolher o mimeType que o navegador grava → guardas + `escolherMime`. **Blindagem:** `tests/voz-interpretacao.test.ts` (11 testes) trava os dois perfis e impede a transcrição voltar ao schema. Vistoria verde (63 testes).
- **Problema (dono)**: a interpretação volta a falhar — no **funcionário** cai sempre em "não entendi"; no **patrão** às vezes pega só os produtos/serviços e perde a placa, ou o contrário. "Já fizemos isso várias vezes e sempre quebra — arrume definitivamente, pra não travar em nenhum dos lados."
- **Diagnóstico a fazer (sem chutar)**: rastrear o pipeline ponta a ponta nos **dois perfis** e isolar a causa real entre:
  - **captura de áudio** (contexto seguro: `getUserMedia` só funciona em HTTPS/localhost; LAN por HTTP silencia o mic → Whisper alucina ou devolve vazio);
  - **transcrição** (Whisper 1×, sem "dica", formato do áudio nativo por aparelho);
  - **interpretação** (prompt + Structured Outputs: placa **sempre** extraída e itens casados por significado, sem um anular o outro);
  - **contexto/permissão** (papel correto por `usuario_id`; catálogo/veículos carregados).
- **Correção**: eliminar a causa raiz e **endurecer** o pipeline pra não regredir — incluindo mensagens claras quando faltar algo (placa OU itens), em vez de "não entendi" genérico.
- **Blindagem (o ponto central do pedido)**: **testes de regressão** que rodam na vistoria e **falham se a voz quebrar de novo** — fixtures de transcrição → JSON validado (patrão e funcionário), cobrindo "placa + itens", "só itens", "só placa", silêncio, e o caso do funcionário (sem custo). Assim o "você sempre quebra" acaba: qualquer mudança futura que derrube a voz é barrada antes do commit.
- **Onde**: `src/components/tela-falar.tsx`, `src/app/api/voz/route.ts`, `src/server/voz-core.ts`, `src/lib/ia/prompt.ts`, `src/lib/ia/schema.ts`, novo `tests/voz-interpretacao.test.ts`.
- **Pronto quando**: patrão e funcionário registram por voz de forma consistente (placa + itens juntos), silêncio responde "não ouvi nada", e os testes de regressão cobrem os dois lados e passam na vistoria.

---

# BLOCO 2 — Segurança (antes de vender)

## Fase 2 — Senha forte no cadastro (melhoria #2) ✅
- **Branch**: `f3-02-senha-forte`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. Regra única `src/lib/validacao/senha.ts` (`senhaForte`: 8+, maiúscula, número, especial — acentuada não conta como especial). Checklist em tempo real (`RequisitosSenha`) nos dois cadastros; campo de senha com **olho** (mostrar/ocultar, `CampoSenha`). Barreira em código na rota `api/convite/aceitar`. **Descoberta:** a política do Supabase (ligada no painel pelo dono) recusa senha fraca até no `admin.createUser` — pegou os usuários de teste (corrigida a senha dos testes p/ forte); nota do CLAUDE.md §13.12 ajustada. `tests/senha.test.ts` (7 testes). Vistoria verde (70 testes).
- **Itens**:
  - **#2** — exigir na criação de conta (**patrão e funcionário**) senha com **1 maiúscula + 1 número + 1 caractere especial** (mínimo 8). Abaixo do campo "senha", lista de requisitos que **acende/apaga em tempo real** conforme o usuário digita (verde quando cumpre, cinza/atenção quando falta). O sistema **só aceita** conta nesse padrão — validado também no servidor (a tela não é a única barreira).
- **Onde**: `src/components/auth/formulario-criar-conta.tsx`, `src/app/api/convite/aceitar/route.ts` (aceitar convite do funcionário), novo `src/lib/validacao/senha.ts` (regra pura, reaproveitável e testável), `tests/senha.test.ts`. CLAUDE.md §13 (nova convenção).
- **Pronto quando**: senha fraca é recusada no app e no servidor; os requisitos aparecem e reagem em tempo real; patrão e funcionário seguem a mesma regra.

---

# BLOCO 3 — Pátio e OS

## Fase 3 — Pátio: autor, data, cores, filtro e limpeza (bugs + melhorias #3, #3.2, #3.3, #3.4, #3.5) ✅
- **Branch**: `f3-03-patio`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. **#3 (bug):** `AUTOR` era placeholder fixo `"—"` nos dois perfis → agora resolve o nome real via `membros` (mapa `usuario_id→nome`, sem N+1); quando o `nome` está vazio (comum no membro do patrão), cai pro rótulo do papel ("Patrão"/"Funcionário"). **#3.2:** tag "Criada em DD/MM/AAAA". **#3.3:** "Últimos lançamentos" removido (função `listarUltimosLancamentos` apagada). **#3.4:** helper `classeStatus` (entregue verde, cancelado vermelho, resto cinza) no Pátio **e** no detalhe. **#3.5:** filtro por status na aba OS (em andamento = padrão · em serviço · aguardando peça · pronto · entregue · cancelada); o Pátio passou a carregar todas as OS (teto 200). `tests/status-cor.test.ts` (3 testes). CLAUDE.md §9/§10. Vistoria verde (73 testes).
- **Itens**:
  - **#3 (bug)** — mostrar **"Registrado por {nome do funcionário}"** em cada OS/orçamento (patrão e funcionário). O componente já renderiza; falta a **página preencher `autor`** com o nome de quem registrou (join `autor_id → membros.nome`).
  - **#3.2** — tag **"Criada em {data}"** abaixo de cada OS/orçamento.
  - **#3.3** — **remover "Últimos lançamentos"** do Pátio (patrão e funcionário) — e a leitura `listarUltimosLancamentos` se ficar órfã.
  - **#3.4** — **cores das tags**: `entregue` → verde, `cancelado` → vermelho, demais → cinza (helper único de cor por status, usado no Pátio e no detalhe).
  - **#3.5** — **botão de filtro** ao lado da aba "Orçamento": abre as opções de status (**em serviço · aguardando peça · entregue · cancelada**) e o Pátio passa a mostrar só o status escolhido.
- **Onde**: `src/components/patio/abas-patio.tsx`, `src/app/patrao/patio/page.tsx`, `src/app/funcionario/patio/page.tsx`, `src/lib/dados/` (preencher `autor`, incluir `criado_em`), `src/lib/rotulos.ts` (cor por status). CLAUDE.md §9/§10.
- **Pronto quando**: cada cartão mostra autor + "Criada em"; sem "últimos lançamentos"; tags coloridas pela regra; filtro por status funcionando — tudo em 360px.

## Fase 4 — Abrir e editar qualquer OS/Orçamento nos dois perfis (melhoria #3.1) ✅
- **Branch**: `f3-04-editar-os`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. Clicar numa OS/orçamento abre o detalhe (funcionário ganhou tela própria `/funcionario/os/[id]`, sem dinheiro); botão **Editar** reusa o modal da voz, agora com **adicionar item do catálogo**. Servidor recalcula tudo em `/api/os/editar` e grava via a RPC transacional **`atualizar_os`** (migração `0019` **aplicada em produção** via `supabase db push`): estorna estoque dos itens antigos → troca itens → baixa o novo → auditoria pelo trigger de UPDATE. Permissões em 3 camadas: funcionário só edita os próprios (rota + RPC checa autoria) e não em dia fechado (trigger `bloquear_dia_fechado`), nunca vê custo/lucro (views). **Bug corrigido na vistoria do dono:** o editor pré-preenchia o Total antigo e ele sobrescrevia a soma dos itens → agora abre vazio (recalcula pelos itens); editar OS entregue atualiza Painel/card ao vivo. **Voltar** do detalhe volta pro Pátio (era Painel). Vistoria verde (73 testes).
- **Itens**:
  - **#3.1** — clicar numa OS/orçamento (patrão **e** funcionário) abre o **detalhe**; nele, um botão **Editar** abre **o mesmo modal de edição da seção Falar** (placa, quantidade, adicionar itens manualmente, pagamento). Vale pra **toda** OS/orçamento. O servidor **recalcula** total/custo/taxa/lucro (nunca confia na tela) e grava em transação com auditoria.
  - **Permissões (CLAUDE.md §11)**: funcionário edita **só os próprios** lançamentos e **até o fechamento**, **nunca** vê custo/lucro no detalhe nem no editor; patrão edita qualquer um. Checado no banco (RLS) **e** no servidor.
- **Onde**: detalhe clicável do funcionário (novo, sem dinheiro) + reuso do `/patrao/os/[id]`, extração do modal de edição da Falar pra um componente compartilhado, novo `src/server/` `editarOrdem`, `src/app/api/voz/recalcular` (reuso). CLAUDE.md §11.
- **Depende de**: Fase 1 (o editor compartilhado sai do fluxo de voz estável).
- **Pronto quando**: qualquer OS/orçamento abre e edita pelos dois perfis; funcionário sem custo/lucro e só nos próprios; total recalculado no servidor; auditoria gravada.

---

# BLOCO 4 — Painel

## Fase 5 — Painel: quanto falta pra pagar o mês e pra lucrar (melhoria #1) ✅
- **Branch**: `f3-05-painel-meta` (+ ajustes em `f3-05b-painel-ajustes`)
- **Status**: ✅ Concluída (03/12/2026) — mesclada na `main`. Bloco **"Meta do mês"** no Painel (`BlocoMeta`): quanto falta pra pagar as contas fixas do mês (`custos_fixos − lucro do mês`) e, depois, "é lucro"; 3 estados (falta/pago/sem contas), função pura `calcularMeta` (5 testes). **Ajustes do dono (5b):** filtros viraram **Hoje · Ontem · Este mês · Mês passado** + ícone de calendário (removido "7 dias"); a meta passou a **seguir o mês do filtro** (mês passado → mês anterior, com o nome do mês no título); números dos cards **responsivos** (`clamp` + truncate) pra não vazar; eixo X do gráfico com **dia + dia da semana** ("Hoje"/"Ontem" nos últimos); painel do **sino** reenquadrado no celular (era `right-0` ancorado no ícone do meio → vazava). Vistoria verde (78 testes).
- **Itens**:
  - **#1** — bloco novo mostrando **quanto falta pra pagar o custo fixo do mês** (soma de `custos_fixos` − lucro acumulado no mês) e **quanto falta pra começar a lucrar de fato** (ponto em que o lucro do mês passa a cobrir os custos). Linguagem de dono de oficina ("faltam R$ X pra pagar as contas do mês", "depois disso é lucro"). **Só patrão** (envolve custo). Cálculo no servidor.
- **Onde**: `src/app/patrao/painel/page.tsx`, `src/lib/dados/` (meta mensal), novo componente de bloco-meta, `tests/` do cálculo. CLAUDE.md §10 (linguagem).
- **Pronto quando**: o patrão vê, no período do mês, quanto falta pra cobrir o custo fixo e a partir de quando está no lucro — número grande, texto simples, sem jargão.

---

# BLOCO 5 — Voz (nova habilidade)

## Fase 6 — Voz: marca, modelo, ano e quilometragem falados (melhoria #4) ✅
- **Branch**: `f3-06-voz-veiculo` (+ `f3-06b-detalhe-km`)
- **Status**: ✅ Concluída (03/12/2026) — mesclada na `main`. A IA de voz extrai **marca/modelo/ano/km** ("45 mil"→45000); `veiculo` no schema Zod + Structured Outputs + prompt. Cartão de confirmação mostra a linha do veículo (marca/modelo·ano·km·cliente); editor (Corrigir) ganhou campos **Marca/Ano/Km** (voz e edição de OS). Grava no veículo ao criar **e atualiza** o já cadastrado (ex.: km nova). Migração **`0020` (coluna `marca`) aplicada em produção**. Exemplos das 2 telas Falar atualizados. +4 testes de regressão. **Ajuste do dono (6b):** no detalhe da OS (os 2 perfis), abaixo da placa a data (hoje/ontem) virou o **KM** do veículo (quando cadastrado). Vistoria verde (82 testes).
- **Itens**:
  - **#4** — a IA passa a reconhecer e levar pro cartão de conferência: **placa, marca, modelo, ano, quilometragem** ("Placa X, marca Y, modelo Z, ano W, X mil km, fiz isso e aquilo"). Sem pagamento → **orçamento**; com pagamento → **OS**. O usuário confere/corrige no cartão antes de salvar.
  - **Atualizar os exemplos** da tela Falar e o texto de "o que uma OS/orçamento deve ter" (CLAUDE.md §6 e os 3 exemplos da Fase 8).
- **Onde**: migração `marca` em `veiculos`; `src/lib/ia/schema.ts` (+ marca/ano/km no `veiculo`), `src/lib/ia/prompt.ts`, `src/server/voz-core.ts` (gravar os campos), `src/components/cartao-confirmacao/*` (novos campos + corrigir), `src/components/tela-falar.tsx` (exemplos). CLAUDE.md §5 e §6. Estende os testes da Fase 1.
- **Depende de**: Fase 1 (base de voz estável) e reusa a Fase 9 do PLAN-2 (cadastrar item inline).
- **Pronto quando**: falar marca/modelo/ano/km preenche o cartão; grava no veículo; sem pagamento vira orçamento, com pagamento vira OS; exemplos atualizados; testes passam.

---

# BLOCO 6 — PDF

## Fase 7 — PDF de OS/Orçamento + logo da oficina (melhoria #5) ✅
- **Branch**: `f3-07-pdf-orcamento` (+ ajustes `f3-07b-pdf-ajustes`)
- **Itens**:
  - **Logo**: botão **ao lado do "Prefiro digitar"** (mesmo tamanho) pra subir um **PNG**; a logo fica **salva por oficina** (Supabase Storage, RLS por `empresa_id`), com **trocar/excluir**. Se já tem logo, mostra a miniatura.
  - **Botão "Gerar PDF"**: depois de confirmar a transcrição, o cartão passa a ter **Cadastrar agora · Corrigir · Gerar PDF**.
  - **Conteúdo do PDF (gerado no SERVIDOR)**: logo · nome do cliente · dados do carro (placa/modelo/…) · itens de **produto** (preço de venda) · **mão de obra** · forma de pagamento · **total**. **NUNCA** `custo` de item nem `taxa` de maquininha nem lucro — garantido por montar no servidor (o funcionário nem recebe esses números). Vale pra OS e orçamento.
- **Técnica**: `@react-pdf/renderer` (grátis) numa Route Handler; Storage pro logo. Sem API paga.
- **Onde**: `src/app/api/pdf/` (nova rota), `src/components/tela-falar.tsx` (botões), `src/components/cartao-confirmacao/*`, upload de logo + `empresas.logo_path` (migração + bucket), `tests/` garantindo que o PDF **não** inclui custo/taxa. CLAUDE.md §2/§5/§15 (nota sobre PDF ≠ nota fiscal).
- **Depende de**: Fases 1 e 6 (dados da OS/veículo completos).
- **Pronto quando**: a oficina sobe/troca/exclui a logo; "Gerar PDF" baixa um orçamento/OS com a logo e só os valores de venda; teste prova que custo/taxa nunca aparecem.
- **Feito** (migração **0021** — coluna `empresas.logo_path` + bucket público `logos`):
  - Logo por oficina no Storage (upload/trocar/excluir via `api/logo` com service role atrás de checagem de membro); botão ao lado do "Prefiro digitar".
  - "Gerar PDF" no cartão da voz + PDF gerado no servidor (`@react-pdf/renderer`), só valores de venda; testes (`comprovante.test.ts`, `pdf.test.ts`) provam que custo/taxa/lucro nunca saem.
  - **Ajustes 7b**: (a) corrigido o bug do "Gerar PDF" — o @react-pdf não carregava a fonte padrão (Helvetica/`unitsPerEm`), resolvido registrando as fontes da marca (Inter + Space Grotesk, embutidas em `src/lib/pdf/fontes/`, traçadas via `outputFileTracingIncludes`); (b) logo só do patrão (funcionário não vê o botão e a rota barra — 403 —, mas a logo ainda sai no PDF que ele gera); (c) botão **PDF** em cada cartão do Pátio (os 2 perfis), abaixo da tag de status, via caminho `{ osId }` no `api/pdf` (patrão lê a OS completa, funcionário pelas views sem dinheiro).

---

## Mapa de fases

| Fase | Branch | Foco | Itens | Tipo |
| --- | --- | --- | --- | --- |
| 1 ✅ | `f3-01-voz-estavel` | Voz para de quebrar (dois lados) + testes de regressão | #6 | 🐞 bug crítico |
| 2 ✅ | `f3-02-senha-forte` | Senha forte no cadastro (patrão + funcionário) + olho | #2 | 🔒 segurança |
| 3 ✅ | `f3-03-patio` | Pátio: autor, "criada em", cores, filtro, remover últimos | #3, #3.2, #3.3, #3.4, #3.5 | 🐞+✨ |
| 4 ✅ | `f3-04-editar-os` | Abrir/editar OS e orçamento nos 2 perfis (editor da voz) + migração 0019 | #3.1 | ✨ melhoria |
| 5 ✅ | `f3-05-painel-meta` (+ ajustes) | Painel: meta do mês + filtros/cards/gráfico/sino | #1 | ✨ melhoria |
| 6 ✅ | `f3-06-voz-veiculo` (+ km no detalhe) | Voz reconhece marca/modelo/ano/km + migração 0020 | #4 | ✨ melhoria |
| 7 ✅ | `f3-07-pdf-orcamento` (+ ajustes 7b) | PDF de OS/orçamento + logo (Storage) + botão no Pátio + fontes da marca + migração 0021 | #5 | ✨ melhoria |

---

## Pendência registrada para o fim (herdada do PLAN-2)

Quando **todas as fases** (deste plano e do PLAN-2) estiverem concluídas: **ligar a confirmação de e-mail** no Supabase (hoje desligada por decisão do dono) e **traduzir os templates** dela.
