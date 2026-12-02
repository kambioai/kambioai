# PLAN-2.md — Melhorias pós-MVP (Marco 3)

Segunda leva de trabalho do Kambio: **bugs e melhorias** levantados em uso real, depois do MVP produtivo (Marco 2 / Fase 14 do [PLAN.md](PLAN.md)). Mesma disciplina: fases testáveis, **uma branch por fase**, **Portaria de Vistoria** no fim, aprovação do dono **antes** do commit/merge.

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma do [PLAN.md](PLAN.md) §"Portaria de Vistoria" (typecheck · lint · build · testes · segurança · 360px).

> Cada item abaixo referencia o número da **lista original** do dono (P = problema/bug, M = melhoria), pra rastreio.

---

## ⚠️ Decisões que mudam o PRD — CONFIRMADAS pelo dono (28/11/2026)

Três itens revertem coisas já decididas. Confirmados pelo dono:

1. **M1.1 — remover o catálogo modelo do segmento no onboarding.** ✅ **Confirmado:** remover o catálogo pré-pronto do onboarding (só o botão de adicionar item). Afeta: passo do onboarding, a feature de catálogo modelo no Painel admin e o seed. → Fase 3.
2. **M2.3 — remover a feature de despesas inteira.** ✅ **Confirmado:** remover de vez; **"contas do mês" passa a ser o único lugar dos custos**. Afeta: bloco do painel, botão `despesa-rapida`, a intenção de voz `despesa`, a tabela `despesas` e testes. → Fase 6.
3. **M4.5 / M4.6 / outros de voz** mudam comportamento do pipeline — sem conflito, só registro.

## Reclassificações (itens que troquei de categoria)

- **M2.2** (editar custos leva pro perfil) → é **bug**, não melhoria.
- **M2.9** (filtro volta pra "7 dias") → é **bug**.
- **M4 / M4.6** (corrigir apaga tudo; áudio vazio alucina OS) → são **bugs**.
- **#3** (sidebar desalinhado) → **bug** de UI.
- **M1.7** (equipe + Stripe) → é uma **feature grande**, não um ajuste simples; ganhou fase própria.

---

# BLOCO 1 — Bugs críticos (destravam o uso)

## Fase 1 — Sessão e login quebrados
- **Branch**: `f2-01-sessao-login`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. **P1**: logado sem vínculo (conta nova que ainda não criou a oficina) era jogado pro `/entrar` pelo `patrao/layout` → loop de "não loga"; agora `rotaPorPapel` e o layout mandam pro `/comecar` (onboarding). **P2**: removido o microfone do passo 6 (era um link que navegava pra fora e perdia o wizard) + texto novo. Teste de regressão `tests/rota-por-papel.test.ts`. Vistoria verde (48 testes).
- **Itens**:
  - **P1** — cadastro cria o usuário no Supabase mas o login depois falha (nem limpando cookies). Investigar o fluxo cadastro → sessão → onboarding.
  - **P2 (parte bug)** — no passo 6 do onboarding, tocar no microfone redireciona pro login e **perde o cadastro**. Provável mesma raiz da P1 (sessão/middleware/PKCE perdida no caminho cadastro→onboarding).
- **Onde**: `src/components/auth/formulario-criar-conta.tsx`, `src/components/onboarding/onboarding-wizard.tsx`, `src/lib/supabase/middleware.ts`, `src/components/auth/formulario-entrar.tsx`.
- **Pronto quando**: cadastrar → cair no onboarding → voltar/atualizar a página → **continuar logado**; e logar com a conta recém-criada funciona de primeira.

---

# BLOCO 2 — Desempenho

## Fase 2 — Navegação instantânea
- **Branch**: `f2-02-navegacao-rapida`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. Causa: sem `staleTimes` no `next.config`, cada troca de seção re-buscava layout + queries do servidor. Fix: `experimental.staleTimes { dynamic: 30, static: 180 }` (segmentos ficam no Router Cache do cliente → revisita/troca instantânea) + `membroAtual`/`adminAtual` no `cache()` do React (dedup por request). Seguro: os 9 pontos de escrita chamam `router.refresh()` → cache invalidado, sem dado velho. Vistoria verde (48 testes).
- **Itens**:
  - **P4** — ~3s de atraso ao trocar de seção. Meta: com o app já carregado, a troca de tela é **imediata** (esqueleto na hora, prefetch das rotas, evitar refetch do que já foi lido, cache por sessão). O carregamento inicial (abrir o app) pode demorar; a troca durante o uso, não.
- **Onde**: `src/components/navegacao/navegacao-perfil.tsx`, `app-shell.tsx`, as `page.tsx` do patrão/funcionário, camada `src/lib/dados/`.
- **Pronto quando**: alternar Painel ↔ Estoque ↔ etc. responde no mesmo instante (esqueleto imediato), sem espera de 3s.

---

# BLOCO 3 — Onboarding

## Fase 3 — Onboarding: catálogo, custos e campos
- **Branch**: `f2-03-onboarding-campos`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. M1 (texto removido), M1.1 (sem catálogo pré-pronto — só botão Adicionar), M1.2 (custo/venda vazios), M1.3 (custo antes de venda), M1.4 (**descrição do serviço** no onboarding e no Estoque — migração `0016_catalogo_descricao.sql` **aplicada em produção**), M1.5 (estoque vazio + "Avisar reposição quando chegar a:"), M1.6 (custos/taxas vazios), M1.8 (texto "Fase 10" removido). **Extra (feedback do dono):** validação do passo "Custos e taxas" — "Continuar" bloqueado + vermelho + rola/destaca o campo em branco se algum custo estiver incompleto. Taxas deixadas livres (0% = sem taxa). Vistoria verde (48 testes).
- **Itens**:
  - **M1** — remover o texto "Pelo segmento a gente já traz um catálogo pronto…" na tela "sua empresa".
  - **M1.1** ⚠️ — não exibir catálogo pré-pronto de nenhum nicho; só o botão de adicionar item.
  - **M1.2** — remover o placeholder "0" dos campos de **custo** e **venda**; campo em branco.
  - **M1.3** — inverter a ordem: **custo** primeiro, **venda** depois.
  - **M1.4** — ao marcar item como **serviço**, exibir campo **"Descrição do serviço"** (opcional, sem limite) + aviso "Uma descrição bem feita agrega valor ao seu serviço…". Vale no onboarding **e** na seção Estoque. → **precisa migração**: coluna `descricao` em `catalogo_itens`.
  - **M1.5** — na tela de estoque do onboarding: remover "0" dos campos "tenho agora / mínimo"; renomear **"mínimo" → "Avisar reposição quando chegar a:"**.
  - **M1.6** — na tela de custos e taxas: remover o "0" dos campos (só número livre).
  - **M1.8** — remover o texto "O convite por link entra na Fase 10…".
- **Onde**: `src/components/onboarding/onboarding-wizard.tsx`, nova migração em `supabase/migrations/`, `src/components/estoque/gerenciar-estoque.tsx` (parte serviço).
- **Pronto quando**: onboarding sem catálogo pré-pronto, campos limpos, ordem custo→venda, serviço com descrição; coluna `descricao` gravando.

## Fase 4 — Onboarding: equipe + Stripe (funcionário extra)
- **Branch**: `f2-04-onboarding-equipe-stripe`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. **Sem teste grátis:** o patrão escolhe e paga o plano (Checkout real) no onboarding, logo após criar a empresa; sem assinatura ativa, não há acesso (gating no `/comecar` e no `patrao/layout`). Fluxo: conta → empresa → **escolher plano + pagar** → catálogo → estoque → custos → equipe → pronto; o wizard retoma no passo certo (prop `inicio`) e confirma o pagamento no retorno do Checkout (`session_id`, independe do webhook). **Equipe ligada ao plano** no onboarding **e** na seção Equipe: Básico = bloqueado + upgrade pro PRO (`atualizarParaPro`, proporcional); PRO = 2 inclusos + extras a R$ 29,90. **Cobrança por vagas** (ativos + convites pendentes): convidar o 3º já cobra, cancelar baixa — `criarConvite`/`cancelarConvite` sincronizam; `criarConvite` recusa no Básico (sem upgrade silencioso). Produtos do Stripe já existiam (teste). Teste `planos.test.ts` (5/10 funcionários). Vistoria verde (52 testes). *(Rota `/escolher-plano` ficou órfã.)*
- **Itens**:
  - **M1.7** — passo "convidar equipe" ligado ao plano:
    - **Básico**: tela bloqueada com "Assine o PRO para liberar" + botão de upgrade + botões de continuar.
    - **PRO**: 2 funcionários inclusos; pode **remover** o 2º; ao adicionar 3º, 4º… cada campo mostra "Investimento por funcionário R$ 29,90/mês".
    - **Continuar** com extras → **Stripe Checkout** com o valor dos extras → confirmar → validar pagamento → voltar ao app → mensagem de **convites enviados** à equipe.
    - Duas opções sempre: "pular e fazer depois" ou "configurar agora".
- **Depende de**: configurar o produto **"Funcionário adicional"** no Stripe (**eu te guio** nessa parte).
- **Onde**: `src/components/onboarding/onboarding-wizard.tsx`, `src/server/assinatura.ts`, `src/lib/stripe/*`, `src/app/api/stripe/webhook/route.ts`, reuso de `src/components/equipe/gerenciar-equipe.tsx`.
- **Pronto quando**: Básico vê bloqueio+upgrade; PRO cadastra 2 inclusos e N extras com cobrança proporcional real no Stripe; convites saem após o pagamento confirmado.

---

# BLOCO 4 — Seção Estoque

## Fase 5 — Estoque: modais e UX
- **Branch**: `f2-05-estoque-modais`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. P3/B3 (trocar de aba fecha o form), M5.1 (edição **no lugar** do item + seletor "Tipo" removido, custo→venda), M5.2 (campos vazios, sem "0"), M5.3 (**modal de confirmação do app** no excluir — componente `ui/modal-confirmacao.tsx` reutilizável, serve pra Fase 11). **Extra (feedback do dono):** removidas as **setinhas (spinner) dos inputs numéricos em todo o app** — CSS global em `globals.css` + `<SemScrollNumero/>` (barra o scroll que mudava o valor), vale pra campos atuais e futuros. Vistoria verde (52 testes).
- **Itens**:
  - **B3 (P3)** — ao trocar entre abas "produto/serviço", o modal aberto deve **fechar**.
  - **M5.1** — ao clicar "editar" num item lá embaixo, abrir a edição **no lugar/visível** (sem jogar pro topo e obrigar a rolar). Remover o seletor **"tipo" (produto/serviço)** do modal de edição: cada aba já é de um tipo.
  - **M5.2** — remover placeholder "0" dos campos ao adicionar item (produto e serviço); campo em branco.
  - **M5.3** — trocar o `confirm()` do navegador por um **modal de confirmação do app** ao excluir.
- **Onde**: `src/components/estoque/gerenciar-estoque.tsx`, `src/components/estoque-funcionario.tsx`, novo componente de **modal de confirmação** reutilizável (serve também pra Fase 11).
- **Pronto quando**: trocar de aba fecha o modal; editar abre no lugar; sem seletor de tipo; excluir usa modal do app; sem "0".

---

# BLOCO 5 — Painel e navegação estrutural

## Fase 6 — Painel: limpeza, filtros e custos ✅
- **Branch**: `f2-06-painel-limpeza`
- **Itens** (todos entregues):
  - **M2.1** — filtros: manter **hoje · ontem · 7 dias · personalizado** (personalizado abre calendário com data de início e fim).
  - **M2.9 (bug)** — ao voltar pro Painel, o filtro deve ficar em **"hoje"** por padrão (hoje volta sempre pra "7 dias").
  - **M2.3** ⚠️ — remover o botão **"lançar despesa"** e todo o fluxo dele; remover o bloco **"despesas"** do topo (mantém os outros 4 + lucro no lugar).
  - **M2.5** — remover o bloco **"serviços que mais saem"** (app e código).
  - **M2.7 (parte)** — remover **"últimos lançamentos"** do Painel (vai pro Pátio na Fase 7).
  - **M2.2 (bug)** — "editar custos" (bloco "contas do mês") hoje leva pro **perfil**; deve abrir uma **tela de custos** com listar/editar/excluir/adicionar.
  - **M4.5 (parte)** — remover o bloco **"lembretes"** do Painel (o push nativo entra na Fase 10).
- **Onde**: `src/app/patrao/painel/page.tsx`, `src/components/filtros-periodo.tsx`, `src/components/despesa-rapida.tsx` (remover), `src/lib/dados/`, nova tela de custos.
- **Pronto quando**: painel enxuto (sem despesas/serviços/últimos lançamentos/lembretes), filtros novos, "hoje" como padrão, "editar custos" abrindo a tela certa.
- **Feito**: painel limpo; filtros hoje/ontem/7dias/personalizado com "hoje" padrão; tela de custos (`src/app/patrao/custos/`, `src/components/custos/`, `src/server/custos.ts`); feature de despesas removida do código (migração `0017_remove_despesas.sql` criada, **ainda não aplicada em produção**).
- **Bônus (causa raiz de M6.1/M7.1)**: `cn()` passou a registrar os tokens de fonte customizados no `tailwind-merge` (`src/lib/utils.ts`), que antes descartava `text-white` dos botões `size="sm"` (texto preto). Corrige o botão da tela de custos **e já resolve** M6.1 ("Convidar") e M7.1 ("Ativar avisos").

## Fase 7 — Reestruturação de navegação: Fechamento, Estoque, Pátio ✅
- **Branch**: `f2-07-navegacao-estrutura` → fechada na `f2-07b-fechamento-historico` (carregou a Fase 7 + as melhorias do Fechamento).
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. Sidebar do patrão `Painel · Pátio · **Falar** · Estoque · Equipe`; **Fechamento** saiu pro topo direito (ao lado do **sino** e da conta). **Pátio** (patrão em `/patrao/patio`, funcionário atualizado) com abas **OS**/**Orçamento** (componente `patio/abas-patio.tsx`) — a IA roteia pelo status ao registrar. **Últimos lançamentos** em ordem no Pátio (M2.7). Painel enxugou (saíram "Contas do mês" e o bloco "Pátio"). **Sino** (`navegacao/sino-comunicados.tsx`) lê os comunicados enviados à oficina — **migração `0018_comunicados_leitura_membro.sql` aplicada em produção** (policy RLS + grant; cast `::text` nos enums plano/segmento). #3: logo alinhado com a coluna de ícones. CLAUDE.md §10 atualizado. **Extra (feedback do dono):** Fechamento virou **abas** (Fechamento do dia · Contas do mês · **Histórico**) em vez de popup — ver Fase 7b abaixo. Vistoria verde (52 testes).
- **Itens**:
  - **M2.6** — **Fechamento** sai do sidebar e vai pro **topo direito** (ao lado do sino), com uma **subjanela "contas do mês"** dentro; o bloco "contas do mês" sai do Painel e passa a viver aqui. O **Estoque** vai pro lugar que era do Fechamento no sidebar. No lugar do Estoque entra a seção **Pátio** (patrão e funcionário veem todos os veículos e a etapa de cada um).
  - **M2.7 (parte)** — "últimos lançamentos" passa a viver **dentro do Pátio**, em **ordem** (não aleatório).
  - **M2.8** — Pátio com duas subjanelas: **"OS"** e **"Orçamento"**. Ao falar/digitar, a IA **roteia** automaticamente pro lugar certo.
  - **M2.4** — **sino** de notificações ao lado do ícone de perfil (avisos que o admin manda).
  - **#3 (bug)** — alinhar/**centralizar** o sidebar (ícones e textos).
- **Onde**: `src/components/navegacao/navegacao-perfil.tsx`, `app-shell.tsx`, `topo-app.tsx`, `src/app/patrao/fechamento/page.tsx`, nova seção Pátio do patrão + `src/app/funcionario/patio/page.tsx`, integração com o roteamento de voz.
- **Depende de**: Fase 6 (que já tira os blocos do Painel). O sino (M2.4) depende do canal de **comunicados do admin** (`src/app/admin/comunicados/`).
- **Pronto quando**: sidebar com Estoque e Pátio no lugar certo e centralizado; Fechamento+contas do mês no topo; Pátio com OS/Orçamento recebendo os lançamentos roteados pela IA.

### Fase 7b — Fechamento: abas + Histórico (feedback do dono)
- **Branch**: `f2-07b-fechamento-historico` (fecha junto com a Fase 7).
- **Entregue**:
  - A "Contas do mês" dentro do Fechamento virou **abas lado a lado** (igual OS/Orçamento do Pátio), não popup: **Fechamento do dia · Contas do mês · Histórico** (`fechamento/painel-fechamento.tsx`).
  - **Histórico** (nova feature): lista cada fechamento salvo (data + quanto entrou em dinheiro/pix/crédito/débito + total), do mais novo pro mais antigo, com **filtro de calendário** pra puxar um dia exato. `listarFechamentos()` em `src/lib/dados`.
  - **Regra — o histórico nunca some**: o fluxo já grava em `fechamentos` (upsert por empresa+dia) e nada apaga a tabela; a RLS `fechamentos_select` já deixa o patrão ler. Sem migração nova.

---

# BLOCO 6 — Voz (Falar)

## Fase 8 — Voz: cartão de confirmação e gravação ✅
- **Branch**: `f2-08-voz-ux`
- **Status**: ✅ Concluída (01/12/2026) — mesclada na `main`. **M4**: "Corrigir" abre **modal de edição** (OS: placa/modelo/cliente/pagamento/itens/total, recalculado no servidor via `/api/voz/recalcular`; lembrete: texto/data/placa) em vez de apagar; botões full-width no mobile. **M4.1**: botão **Cancelar** na gravação (não chama a IA). **M4.2**: **3 exemplos** (OS/Orçamento/Lembrete) à esquerda. **M4.4**: **timer** visível (0:00–1:00); áudio só vai quando o usuário manda.
  - **Troca de motor de IA** (feedback do dono, idas e vindas): Gemini 3.1→3.5 (pendurava p/ contas novas) → OpenAI (gpt-4o-transcribe/mini, structured outputs) → **revertido a pedido** → ficou no **Groq** (`whisper-large-v3-turbo` + `gpt-oss-120b`). Chaves Groq/OpenAI no `.env.local` (OpenAI sem uso).
  - **Fluidez (análise linha a linha)**: JSON travado com **Structured Outputs (`json_schema`)** no gpt-oss (fim do "formato inválido → retry refaz tudo"); **transcreve 1× só** (retry só na interpretação); **sem a "dica"** do Whisper; **match de item por significado** (resolve catálogo sem sinônimo); **captura de áudio** com warm-up + sem noise-suppression (a placa não some).
  - **Extras**: **placa livre** (sem validação de formato, só MAIÚSCULAS — `placaMaiuscula`); **sem pagamento = Orçamento** (status + tag "Orçamento" no lugar do "—").
  - Já adianta itens da Fase 9: **M4.6** (silêncio → "Não ouvi nada"), parte de **M4.3** (placa) e parte de **M4.7** (item fora do catálogo casado por significado — falta só o "Cadastrar item" inline). Vistoria verde (52 testes).
- **Itens**:
  - **M4 (bug)** — o botão **"corrigir"** hoje volta pra tela e **apaga tudo**; deve abrir um **modal de edição** dos itens. Os botões "cadastrar agora" e "corrigir" estão **finos/pequenos no mobile** — deixar responsivos.
  - **M4.1** — botão **"cancelar"** durante a gravação (descarta sem gastar token da IA).
  - **M4.2** — no texto "toque e fale uma OS…", incluir também um **exemplo de orçamento**; os **3 exemplos** alinhados à esquerda, um embaixo do outro.
  - **M4.4** — **limite de 60s** com **timer visível** no topo; a IA **nunca corta antes** do usuário enviar (áudio de 20s só vai quando ele mandar).
- **Onde**: `src/components/tela-falar.tsx`, `src/components/cartao-confirmacao/cartao-confirmacao.tsx`, `cartao-lembrete.tsx`, `src/components/botao-falar/botao-falar.tsx`.
- **Pronto quando**: "corrigir" edita sem apagar; botões grandes no mobile; cancelar funciona; timer visível e sem corte antecipado.

## Fase 9 — Voz: inteligência e robustez ✅
- **Branch**: `f2-09-voz-inteligencia`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. **M4.3**: autocorreção na fala (prompt) — "errei, é a ABC1D23"/"não, foi balanceamento"/"na verdade no pix" → usa sempre o valor corrigido (testado ao vivo); frases longas capturam tudo. **M4.7**: item **fora do catálogo** mostra "Cadastrar item" no cartão → modal (produto/serviço, nome pré-preenchido, custo/preço/estoque/mínimo, mesmos campos do estoque) → `adicionarItem` (agora devolve o `id`) → a OS **re-casa** o item (seta `itemId` no intent) e **recalcula** via `/api/voz/recalcular`. Só pro patrão (quem define preço). **M4.6** já tinha saído na Fase 8 (silêncio → "Não ouvi nada"). Vistoria verde (52 testes).
- **Já feito na Fase 8**: **M4.6** (silêncio → "Não ouvi nada. Fale de novo."); parte de **M4.3** (placa livre + sempre extraída); parte de **M4.7** (item fora do catálogo casado por significado).
- **Itens**:
  - **M4.3** — IA entende frase mais longa e **autocorreção** na fala (ex.: "errei, não é essa placa, é a X") → usar a placa certa. (Parte da lentidão já foi resolvida ao desligar o "pensamento"; aqui é ajuste de **prompt**.)
  - **M4.6 (bug)** — áudio **vazio/silêncio** hoje faz a IA **alucinar** uma OS falsa; deve devolver **"Não ouvi nada, fale novamente"**.
  - **M4.7** — item falado/digitado **fora do catálogo** → botão **"Cadastrar item"** que abre o **mesmo modal** do onboarding (nome, tipo, custo, venda, estoque, aviso mínimo) **sem sair da tela**; depois segue o envio. Vale pra OS e orçamento.
- **Onde**: `src/lib/ia/prompt.ts`, `src/lib/ia/schema.ts`, `src/app/api/voz/route.ts`, `src/server/voz-core.ts`, `src/components/tela-falar.tsx`, reuso do modal de item (Fase 5).
- **Pronto quando**: autocorreção funciona; silêncio devolve o aviso certo; item novo se cadastra inline sem perder o que foi falado.

---

# BLOCO 7 — Notificações, Equipe, Conta

## Fase 10 — Lembretes e push nativo ✅
- **Branch**: `f2-10-push-lembretes`
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. **M7.2**: avisos **ligados por padrão** (`AutoAtivarPush` no app-shell pede permissão 1x por aparelho) + **modal de confirmação ao desligar** na Conta. **M7.1**: botão branco (já resolvido pelo `cn()` da Fase 6). **M4.5**: lembrete→push já roda pelo cron de 5 min; corrigir edita o texto + botões largos (Fase 8). **Push novo** (p/ o aviso do M7.2 ser verdadeiro): **OS paga** e **mudança de status** feitas por funcionário → avisam o patrão (`notificarOsPaga`/`notificarStatus`). **🔒 Bug de segurança corrigido:** o funcionário herdava `papel=patrao` no pipeline de voz (RLS `membros_select` deixa ver todos os membros; `.limit(1)` sem filtrar pegava o patrão) → via custo/lucro no cartão. Corrigido com filtro `usuario_id = auth.uid()` em `voz-core` e `operacao`. **Áudio (voz do funcionário no celular):** removida a conversão pra WAV (`OfflineAudioContext` a 16 kHz **produz silêncio no iOS** → Whisper alucinava "E aí"); agora envia o áudio **nativo** (webm/mp4) direto pro Whisper. *(Obs.: o microfone exige contexto seguro — HTTPS ou localhost; LAN por HTTP bloqueia/silencia o mic.)* Vistoria verde (52 testes).
- **Itens**:
  - **M4.5** — lembrete vira **push nativo** no celular (com som), não mais um bloco no Painel. Botões "criar lembrete/corrigir" mais largos; "corrigir" abre o campo pra **editar o texto** e aí sim criar.
  - **M7.2** — "ativar avisos" **ligado por padrão** (pede permissão ao celular por padrão); desligar abre **modal de confirmação** avisando que deixará de ser avisado (OS paga, mudança de status, lembrete).
  - **M7.1** — texto do botão "ativar avisos" em **branco** (contraste).
- **Onde**: `src/components/push/ativar-push.tsx`, `src/lib/push/*`, `src/app/api/cron/*`, `src/app/patrao/conta/page.tsx`, `cartao-lembrete.tsx`.
- **Depende de**: Fase 6 (remoção do bloco de lembretes do Painel).
- **Pronto quando**: lembrete chega como push nativo; avisos vêm ligados com permissão; desativar pede confirmação.

## Fase 11 — Equipe e Conta: ajustes finais ✅
- **Branch**: `f2-11-equipe-conta` (+ `f2-11b-plano-equipe-manual`)
- **Status**: ✅ Concluída (02/12/2026) — mesclada na `main`. **M6.1**: botão "Convidar" já branco (variante `principal` + fix do `cn()` da Fase 6). **M6.2**: `criarConvite` avisa se o e-mail já tem conta no Kambio (busca em `membros` por e-mail, service role, `ilike` sem maiúsculas) — não gera convite que o cadastro recusaria depois. **M6.3**: desativar/reativar/excluir passam pelo `ModalConfirmacao`; novo botão **Excluir** (`excluirFuncionario`) apaga a conta via service role — a FK `membros.usuario_id → auth.users ON DELETE CASCADE` remove vínculo e push, e as OS ficam no histórico (`autor_id` nulo). Cartão do funcionário reflui pra 360px. **+ Fase 11b** (abaixo). Vistoria verde (52 testes).
- **Itens**:
  - **M6.1** — texto do botão "convidar" em **branco** (hoje preto, sem contraste).
  - **M6.2** — **validar e-mail** no convite: se já existir conta com aquele e-mail, avisar; senão, enviar o link (já funciona).
  - **M6.3** — **modal de confirmação** em "desativar/reativar"; adicionar botão **"excluir"** funcionário.
- **Onde**: `src/components/equipe/gerenciar-equipe.tsx`, `src/server/equipe.ts` e rotas de convite.
- **Pronto quando**: botão legível; convite avisa e-mail existente; desativar pede confirmação; excluir funciona.

### Fase 11b — Plano só muda na Conta (bug: desativar rebaixava sozinho)
- **Branch**: `f2-11b-plano-equipe-manual` (fecha junto com a Fase 11).
- **Bug (feedback do dono)**: desativar/excluir funcionário chamava `sincronizarAssinaturaFuncionarios`, que gravava `empresas.plano = planoPorFuncionarios(vagas)` (`0 → basico`) e trocava o item base no Stripe → caía pro cadeado da Equipe mesmo com funcionários restantes.
- **Correção**: a sincronização passou a ajustar **só a quantidade de "funcionário adicional"** (3º+) e **nunca** toca no plano nem no item base. Desativar/excluir — até 0 funcionários — mantém o **PRO ativo**.
- **Troca de plano explícita (só na Conta)**: `GerenciarPlano` abaixo de "Gerenciar assinatura" — **upgrade** (Básico→PRO, `atualizarParaPro`) e **downgrade** (PRO→Básico, `rebaixarParaBasico`) com **modal + palavra-chave "confirmar"**. O downgrade desativa a equipe na hora (acesso cortado) preservando o histórico (app de cada um + lançamentos no Pátio) e cancela convites pendentes.
- **Onde**: `src/server/assinatura.ts`, `src/components/assinatura/gerenciar-plano.tsx`, `src/app/patrao/conta/page.tsx`.

---

## Mapa de fases

| Fase | Branch | Foco | Itens da lista |
| --- | --- | --- | --- |
| 1 ✅ | `f2-01-sessao-login` | Login/sessão quebrados | P1, P2(bug) |
| 2 ✅ | `f2-02-navegacao-rapida` | Navegação instantânea | P4 |
| 3 ✅ | `f2-03-onboarding-campos` | Onboarding: catálogo/custos/campos | M1, M1.1, M1.2, M1.3, M1.4, M1.5, M1.6, M1.8 + validação custos |
| 4 ✅ | `f2-04-onboarding-equipe-stripe` | Equipe no onboarding + Stripe extras (sem trial) | M1.7 |
| 5 ✅ | `f2-05-estoque-modais` | Estoque: modais e UX + sem setinhas | P3, M5.1, M5.2, M5.3 |
| 6 | `f2-06-painel-limpeza` | Painel: limpeza/filtros/custos | M2.1, M2.2, M2.3, M2.5, M2.7(parte), M2.9, M4.5(parte) |
| 7 ✅ | `f2-07-navegacao-estrutura` (+ `f2-07b-fechamento-historico`) | Fechamento/Estoque/Pátio + sino + sidebar + abas/Histórico do Fechamento | M2.4, M2.6, M2.7, M2.8, #3 + Histórico |
| 8 ✅ | `f2-08-voz-ux` | Voz: cartão/gravação + motor Groq (structured outputs) + fluidez + placa livre + orçamento auto | M4, M4.1, M4.2, M4.4 + extras (M4.6, parte de M4.3/M4.7) |
| 9 ✅ | `f2-09-voz-inteligencia` | Voz: inteligência e robustez (autocorreção + cadastrar item inline) | M4.3, M4.6, M4.7 |
| 10 ✅ | `f2-10-push-lembretes` | Lembretes → push nativo (+ push OS paga/status, fix segurança papel, áudio nativo mobile) | M4.5, M7.1, M7.2 |
| 11 ✅ | `f2-11-equipe-conta` (+ `f2-11b-plano-equipe-manual`) | Equipe/Conta: e-mail no convite, confirmação+excluir, plano só muda na Conta | M6.1, M6.2, M6.3 |

---

## Pendência registrada para o fim

Quando **todas as fases acima** estiverem concluídas: **ligar a confirmação de e-mail** no Supabase (hoje desligada por decisão do dono) e **traduzir os templates** dela — conforme combinado.
