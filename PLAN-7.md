# PLAN-7.md — Painel admin pronto pra produção (Marco 8)

Sétima leva de trabalho do Kambio. Nasce de uma auditoria do **painel admin** com o dono, às vésperas de **sair pra vender o SaaS presencialmente**. O objetivo é deixar o admin honesto, enxuto e pronto pra receber cliente pagante de verdade: tirar tudo que cheira a "teste/rascunho", mostrar só clientes reais, apertar a régua de inadimplência pra 24h, e garantir uma **conta de cortesia do dono** com acesso total sem pagar (pra demonstração na rua).

**Princípio que atravessa o plano:** o painel do dono mostra **a verdade do negócio** — só empresas reais (com dono e assinatura), números dentro do quadro, status que bate com o Stripe. **Nenhum dado de cliente é apagado** por bloqueio ou cancelamento (só o próprio dono apaga contas de teste, de propósito). A IA só interpreta; quem bloqueia, cobra e grava é o servidor.

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma dos planos anteriores (typecheck · lint · build · testes · segurança · 360px), com **aprovação do dono ANTES do commit, do merge e do push pra `main`** — cada fase é uma branch própria. A numeração de migração continua de onde o PLAN-6 parou (a `0033` foi pulada no histórico; a última aplicada é a **0037**): **0038** (Fase 2), **0039** (Fase 3), **0040** (Fase 6), **0041** (Fase 7), **0042** (Fase 8).

---

## Decisões travadas (não reabrir sem pedir)

1. **Sem período de teste — em lugar nenhum.** Não existe teste grátis. O status interno `teste` (empresa criada que ainda não pagou) é **renomeado para `pendente`** — o fluxo "cria conta → onboarding → assina → paga" continua igual; só o nome muda, pra deixar claro que não há trial. → **Fase 2**.
2. **Conta de cortesia do dono.** A empresa **"oficina do zayia"** (patrão `isaiasguimaraeszika@hotmail.com`) tem **acesso total sem pagar**, pra sempre, via coluna `empresas.isento`. Funciona **sem assinatura no Stripe** (sobrevive ao go-live). É a conta de demonstração da prospecção presencial — não é burlar cobrança, é a conta de dono. → **Fase 3**.
3. **Régua de inadimplência 24h.** Cartão recusado → "Em atraso" + push "você tem 24h" → **bloqueio de acesso após 24h** (app não abre, só a tela de regularizar com botão pro Stripe). O Stripe segue tentando recobrar por **7 dias**; quando desiste, emite o cancelamento → status **Cancelada**. Reativa na hora se pagar. **Nenhum dado some em bloqueio nem em cancelamento.** → **Fase 4**.
4. **Admin não vê dado pessoal da oficina.** O **Modo suporte** (acesso só-leitura registrado) e a seção **Suporte/Chamados** são **removidos por completo** — suporte passa 100% pelo WhatsApp (PLAN-6 Fase 3). *(Reabre a decisão do PLAN-6, que tinha mantido os chamados.)* → **Fase 7**.
5. **Comunicado só pra quem já era usuário.** Um comunicado enviado **não aparece** pra quem criou a conta depois do envio — a visibilidade compara a data de envio com a data em que o membro foi criado (vale pra patrão, funcionário e gerente). → **Fase 8**.

---

## Ordem de prioridade (racional)

1. **Faxina visível primeiro:** Visão geral alinhada e sem blocos de ruído (Fase 1), fim do "teste" (Fase 2).
2. **O que destrava a venda:** conta de cortesia (Fase 3) e régua 24h de verdade (Fase 4) — sem isso o dono não vende nem cobra direito.
3. **Painel honesto:** só empresas reais e ficha limpa (Fase 5), Uso de IA real + frases capturadas (Fase 6).
4. **Enxugar e fechar:** remover Suporte (Fase 7), gestão de comunicados (Fase 8).
5. **Operação final:** limpeza dos dados de teste (Fase 9) e go-live do Stripe (Fase 10) — por último, pra nunca ficar sem conta de demonstração.

---

# BLOCO 1 — Faxina do painel

## Fase 1 — Visão geral: alinhar cartões + remover 2 blocos
- **Branch**: `f7-01-visao-geral-limpeza`
- **Itens**:
  - **Cartões alinhados**: os 4 cartões do topo (MRR, Empresas ativas, Custo de IA, Margem) hoje estouram o quadro — o número grande (`text-painel`) não cabe no cartão em telas estreitas (grid de 4 colunas / 360px). Fazer o número caber dentro do quadro, encolhendo/quebrando sem vazar.
  - **Remover ruído**: apagar por completo os blocos **"Empresas por status"** e **"Empresas em risco"**. Mantém o gráfico **"Receita recorrente por mês"**.
- **Técnica**: ajuste de estilo em `CartaoEstatistica`/`ValorReais` (ex.: `min-w-0`, `tabular-nums`, `break-words` e/ou tamanho responsivo do número). Remover o JSX dos dois blocos em `visao-geral/page.tsx` e os campos `porStatus`/`emRisco` (e o tipo `ContagemStatus`, se não usado em outro lugar) de `VisaoGeralAdmin`/`lerVisaoGeralAdmin` — deixar o data layer sem código morto.
- **Onde**: `src/components/admin/cartao-estatistica.tsx`, `src/components/valor-reais/valor-reais.tsx` (se preciso), `src/app/admin/visao-geral/page.tsx`, `src/lib/dados/admin.ts`.
- **Migração**: **nenhuma**.
- **Depende de**: nada.
- **Pronto quando**: os 4 números aparecem inteiros dentro do quadro em 360px e no desktop; os dois blocos sumiram; nenhum teste quebra.

## Fase 2 — Fim do "teste": renomear status para `pendente`
- **Branch**: `f7-02-status-pendente`
- **Itens**:
  - Renomear o valor do enum `status_assinatura`: **`teste` → `pendente`**. As linhas existentes viram `pendente` automaticamente (é o mesmo valor renomeado).
  - O `default` da coluna `empresas.status_assinatura` passa a ser `'pendente'`.
  - Remover o botão **"Estender teste"** e a Server Action `estenderTeste`.
  - Tirar a palavra "teste" de todos os rótulos/menções no admin e no app. O fluxo de "criou, ainda não pagou → barrado no onboarding até assinar" continua **idêntico**, só com o nome novo.
- **Técnica**: migração 0038 (`alter type status_assinatura rename value 'teste' to 'pendente'` + `alter table empresas alter column status_assinatura set default 'pendente'`). Atualizar `StatusAssinatura` em `src/lib/stripe/acesso.ts`, o tipo gerado em `src/types/supabase.ts`, `rotuloStatusAssinatura` e `CORES` do selo, o ramo que tratava `'teste'` como completo (vira `'pendente'`), e os redirects de onboarding nos layouts. Remover `estenderTeste`/`definirStatus('teste')` de `src/server/admin.ts` e o botão correspondente em `AcoesEmpresa` (o resto desse componente sai na Fase 5). Ajustar `src/lib/mock/admin.ts` e `src/server/onboarding.ts` se referenciarem `'teste'`.
- **Onde**: migração **0038**, `src/types/supabase.ts`, `src/lib/stripe/acesso.ts`, `src/lib/rotulos.ts`, `src/components/admin/selo-status.tsx`, `src/components/admin/acoes-empresa.tsx`, `src/app/patrao/layout.tsx`, `src/app/funcionario/layout.tsx`, `src/server/admin.ts`, `src/server/onboarding.ts`, `src/lib/mock/admin.ts`, testes, CLAUDE.md §5b/§7/§11.
- **Migração**: **0038** (passo manual do dono no painel do Supabase).
- **Depende de**: nada.
- **Pronto quando**: não existe mais a palavra "teste" como status no código nem nas telas; empresa nova nasce `pendente` e continua barrada até pagar; typecheck/lint/testes passam.

---

# BLOCO 2 — O que destrava a venda

## Fase 3 — Conta de cortesia (acesso grátis do dono)
- **Branch**: `f7-03-conta-cortesia`
- **Itens**:
  - Coluna **`empresas.isento`** (boolean, default false).
  - Empresa isenta = `nivelAcesso` **sempre "completo"**; a régua de cobrança nunca a bloqueia; o **webhook do Stripe nunca a rebaixa** (ignora `payment_failed`/`past_due`/`deleted` quando `isento`).
  - Marcar **"oficina do zayia"** como `isento = true`. Passa a ter acesso total mesmo **sem assinatura** no Stripe.
- **Técnica**: migração 0039 (`empresas.isento boolean not null default false`). `nivelAcesso` (e/ou um wrapper no layout) recebe `isento` e retorna "completo". `src/app/patrao/layout.tsx` lê `isento` e pula o redirect de pagamento e a régua. No webhook, checar `isento` antes de mudar status. `carregarEmpresas` traz `isento`. O `update` que marca a oficina do zayia é passo pontual (SQL do dono ou via service com confirmação).
- **Onde**: migração **0039**, `src/types/supabase.ts`, `src/lib/stripe/acesso.ts`, `src/app/patrao/layout.tsx`, `src/app/api/stripe/webhook/route.ts`, `src/lib/dados/admin.ts`, CLAUDE.md §7.
- **Migração**: **0039** (passo manual do dono).
- **Depende de**: Fase 2 (mesma área de status/acesso).
- **Pronto quando**: a oficina do zayia tem `isento=true` e acesso completo sem assinatura; um `invoice.payment_failed` simulado numa empresa isenta **não** a bloqueia; teste novo cobre o caso isento.

## Fase 4 — Régua 24h → bloqueio → 7 dias → cancelada
- **Branch**: `f7-04-regua-24h`
- **Itens**:
  - `inadimplente` → **bloqueado após 24h** (conta em **horas**, não em dias). Acaba a fase intermediária de "só leitura".
  - Rótulo `inadimplente` → **"Em atraso"**.
  - **Tela de bloqueio**: app não abre; mensagem clara + **botão pro Stripe** (pagar / trocar cartão).
  - **Push de recusa**: ao falhar o pagamento, avisar "você tem 24h pra regularizar".
  - **Cancelamento**: o Stripe tenta recobrar por **7 dias** (config no painel do dono); ao desistir, `customer.subscription.deleted` → **Cancelada**. `invoice.paid` reativa pra **ativa** na hora. Nada é apagado.
- **Técnica**: em `src/lib/stripe/acesso.ts`, trocar `DIAS_SO_LEITURA`/`DIAS_BLOQUEIO` por `HORAS_BLOQUEIO = 24` e uma função de horas; `nivelAcesso(inadimplente)`: `>= 24h → bloqueado`, senão `completo`. Ajustar `avisoCobranca`. `rotuloStatusAssinatura.inadimplente = "Em atraso"`. Garantir o botão de portal na `AssinaturaBloqueada`. Disparo de push no caminho `invoice.payment_failed` (usar os builders de `src/server/notificacoes.ts`). Atualizar o card "Cobrança" da ficha, que hoje importa `DIAS_SO_LEITURA`/`DIAS_BLOQUEIO`.
- **Onde**: `src/lib/stripe/acesso.ts`, `src/lib/rotulos.ts`, `src/components/assinatura/assinatura-bloqueada.tsx`, `src/components/assinatura/aviso-cobranca.tsx`, `src/app/api/stripe/webhook/route.ts`, `src/server/notificacoes.ts`, `src/app/admin/empresas/[id]/page.tsx`, testes de `acesso`, CLAUDE.md §7/§8.
- **Migração**: **nenhuma** (`inadimplente_desde` já existe).
- **Depende de**: Fase 3 (isento tem que furar a régua).
- **Pronto quando**: inadimplente há <24h = completo; >=24h = bloqueada (não abre app, botão pro Stripe); `invoice.paid` volta pra ativa; `subscription.deleted` vira cancelada; teste de `nivelAcesso` em horas passa.

---

# BLOCO 3 — Painel honesto

## Fase 5 — Empresas só com clientes reais + ficha limpa
- **Branch**: `f7-05-empresas-ficha`
- **Itens**:
  - A lista de **Empresas** mostra só empresa **real**: com **patrão (e-mail)** e **`stripe_customer_id`** (ou `isento`). Esconde as órfãs / de teste.
  - Remover o bloco **"Ações"** inteiro da ficha → fica só as **informações** + o card **"Monitor da IA"**.
  - **"Cliente desde"** passa a mostrar a **data** em que o dono assinou/criou a conta, não a contagem de dias.
- **Técnica**: `carregarEmpresas` traz `stripe_customer_id`, o papel `patrao` (há membro patrão?) e `isento`; um helper `empresaReal(e)` filtra em `listarEmpresasAdmin`. Remover `<AcoesEmpresa/>` da ficha e **apagar** `acoes-empresa.tsx`; remover as actions órfãs (`bloquear/desbloquear/definirStatus`) de `src/server/admin.ts` (a régua é automática agora). "Cliente desde": formatar `criadoEmISO` como data pt-BR.
- **Onde**: `src/lib/dados/admin.ts`, `src/app/admin/empresas/page.tsx`, `src/app/admin/empresas/[id]/page.tsx`, `src/components/admin/acoes-empresa.tsx` (remover), `src/components/admin/lista-empresas.tsx`, `src/server/admin.ts`, CLAUDE.md §"Painel admin".
- **Migração**: **nenhuma**.
- **Depende de**: Fases 2, 3 e 4.
- **Pronto quando**: a lista só traz empresa com dono + Stripe (ou isenta); a ficha não tem "Ações", só info + Monitor da IA; "Cliente desde" é uma data; typecheck limpo (sem imports órfãos).

## Fase 6 — Uso de IA real + "Frases que a IA não entendeu" de verdade
- **Branch**: `f7-06-uso-ia-frases`
- **Itens**:
  - Totais e lista de **Uso de IA** só com empresas reais (reusa o filtro da Fase 5).
  - **Capturar** a frase que a IA não entendeu: quando a interpretação falha (erro do LLM, intenção não reconhecida, JSON fora do esquema após o retry), gravar **transcrição + motivo + empresa + data**.
  - Mostrar essas frases no admin (hoje a lista é um `[]` fixo). **Teste ponta a ponta.**
- **Técnica**: migração 0040 — nova tabela `frases_nao_entendidas` (`empresa_id`, `transcricao`, `motivo`, `criado_em`), só service role (admin lê; a rota de voz insere via service). Em `src/app/api/voz/route.ts`, gravar no caminho de falha. `lerUsoIaAdmin` lê as frases reais e aplica o filtro de empresas reais. A tela já renderiza `frasesFalharam` (tipo `FraseFalhou` já existe).
- **Onde**: migração **0040**, `src/app/api/voz/route.ts`, `src/lib/dados/admin.ts`, `src/app/admin/uso-ia/page.tsx`, `src/types/supabase.ts`, `src/lib/mock/admin.ts`, CLAUDE.md §6.
- **Migração**: **0040** (passo manual do dono).
- **Depende de**: Fase 5 (filtro de empresas reais).
- **Pronto quando**: falar/digitar uma frase sem sentido a captura e ela aparece no admin com texto, motivo, empresa e data; totais/lista só de empresas reais; teste cobre a captura (E2E descrito no PR).

---

# BLOCO 4 — Enxugar e fechar

## Fase 7 — Remover Suporte (seção + modo suporte)
- **Branch**: `f7-07-remover-suporte`
- **Itens**:
  - Remover a seção **Suporte** do admin: página, item de menu e `listarChamados`.
  - Remover o **Modo suporte**: `registrarModoSuporte`, a página `empresas/[id]/suporte`, e o log `suporte_acessos`.
  - Deixar o suporte 100% no WhatsApp (já existe na Conta).
- **Técnica**: apagar `src/app/admin/suporte/` e `src/app/admin/empresas/[id]/suporte/`; tirar "Suporte" do menu em `admin/layout.tsx`; remover `listarChamados`/`registrarModoSuporte` de `admin.ts`/`dados/admin.ts`. Migração 0041 com `drop table` de `chamados` e `suporte_acessos` (e tipos ligados), se existirem — pra remover "por completo" como pedido. Conferir que nada mais lê essas tabelas.
- **Onde**: `src/app/admin/suporte/*` (remover), `src/app/admin/empresas/[id]/suporte/*` (remover), `src/app/admin/layout.tsx`, `src/server/admin.ts`, `src/lib/dados/admin.ts`, migração **0041**, CLAUDE.md §4/§10/§11.
- **Migração**: **0041** (drops — passo manual do dono).
- **Depende de**: Fase 5 (o modo suporte já saiu da ficha junto com "Ações").
- **Pronto quando**: não há seção Suporte nem Modo suporte em lugar nenhum; menu do admin sem "Suporte"; typecheck limpo; nenhuma referência órfã a `chamados`/`suporte_acessos`.

## Fase 8 — Comunicados: editar / excluir / reenviar + regra do novo usuário
- **Branch**: `f7-08-comunicados-gestao`
- **Itens**:
  - Botões de **editar**, **excluir** e **reenviar** o comunicado (reenviar dispara o push de novo e atualiza a data de envio).
  - Regra: o comunicado **só aparece pra quem já era membro quando foi enviado** — compara `comunicados.enviado_em` com `membros.criado_em`. Vale pra patrão, funcionário e gerente.
- **Técnica**: Server Actions `editarComunicado` / `excluirComunicado` / `reenviarComunicado` em `src/server/admin.ts` (checam admin; reenviar re-dispara push e seta `enviado_em = now`). Componente client com os botões na lista de comunicados. Migração 0042: alterar a policy `comunicados_select_membro` (da 0018) acrescentando `and comunicados.enviado_em >= m.criado_em` — a RLS é quem entrega ao sino, então a regra mora lá (o `listarAvisos` passa por ela).
- **Onde**: migração **0042**, `src/server/admin.ts`, `src/app/admin/comunicados/page.tsx` (+ componente de item com botões), `src/lib/dados/admin.ts` (se preciso), CLAUDE.md §"Painel admin"/§10.
- **Migração**: **0042** (passo manual do dono).
- **Depende de**: nada.
- **Pronto quando**: o admin edita, exclui e reenvia por botões; um usuário criado **depois** do envio não vê o comunicado no sino; ao reenviar, esse usuário passa a ver; teste da regra de visibilidade passa.

---

# BLOCO 5 — Operação final

## Fase 9 — Limpeza dos dados de teste no Supabase *(destrutivo)*
- **Branch**: `f7-09-limpeza-dados` (só doc/script — a operação roda no Supabase).
- **Itens**: apagar as empresas de teste (0 membros / nome "teste" / sem Stripe real) e os usuários órfãos, deixando só a **cortesia** ("oficina do zayia") + clientes reais.
- **Técnica**: script SQL de limpeza, conferindo FKs/cascade (empresa → membros, veículos, OS, etc., e `auth.users` dos membros órfãos). **O dono confirma a lista exata antes de qualquer `delete`.**
- **Migração**: **nenhuma** (é dado, não schema).
- **Depende de**: Fases 1-8 no ar; **antes** do go-live.
- **Pronto quando**: só a conta de cortesia + clientes reais restam no Supabase e no painel.

## Fase 10 — Go-live do Stripe (test → live)
- **Branch**: — (passo **manual do dono**, não é código).
- **Itens**: ativar a conta Stripe; recriar produtos/preços em modo **Live** (Básico, PRO, Funcionário adicional); criar **webhook Live** apontando pro domínio de produção; trocar as variáveis na Vercel (`STRIPE_SECRET_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_*`); **redeploy**.
- **Migração**: **nenhuma**.
- **Depende de**: Fase 3 (a cortesia precisa estar garantida — ela funciona sem Stripe, então sobrevive à troca de chaves).
- **Pronto quando**: um pagamento real de teste entra, o webhook Live ativa a empresa, e a conta de cortesia segue com acesso total sem cobrança.

---

## Mapa de fases

| Fase | Branch | Foco | Migração | Tipo |
| --- | --- | --- | --- | --- |
| 1 | `f7-01-visao-geral-limpeza` | Cartões alinhados + remover 2 blocos | — | ✨ UI |
| 2 | `f7-02-status-pendente` | `teste` → `pendente`, fim do trial | 0038 | 🧱 base |
| 3 | `f7-03-conta-cortesia` | `empresas.isento` — acesso grátis do dono | 0039 | 🧱 base |
| 4 | `f7-04-regua-24h` | Inadimplência 24h → bloqueio → 7d → cancelada | — | 🧱 cobrança |
| 5 | `f7-05-empresas-ficha` | Só empresas reais + ficha sem "Ações" | — | ✨ painel |
| 6 | `f7-06-uso-ia-frases` | Uso de IA real + capturar frases não entendidas | 0040 | 🧱 feature |
| 7 | `f7-07-remover-suporte` | Remover Suporte + Modo suporte | 0041 | 🧱 remoção |
| 8 | `f7-08-comunicados-gestao` | Editar/excluir/reenviar + regra do novo usuário | 0042 | 🧱 feature |
| 9 | `f7-09-limpeza-dados` | Apagar dados de teste do Supabase | — | ⚠️ destrutivo |
| 10 | — (manual do dono) | Go-live do Stripe (test → live) | — | 🔧 operação |

---

> Fonte da verdade do produto: **[PRD.md](PRD.md)**. Em dúvida sobre comportamento, consulte-o antes de inventar.
