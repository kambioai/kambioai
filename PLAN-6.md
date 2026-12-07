# PLAN-6.md — Painel admin atualizado + suporte (Marco 7)

Sexta leva de trabalho do Kambio. Nasce de uma auditoria do **painel admin** (o app do dono do SaaS), construído lá no PLAN-1 (Fase 13) e que **ficou para trás** depois de quatro planos de novas features (Groq, SKU, gerente, cobrança por assento). Dois números do admin hoje estão **errados ou zerados** — e número errado no painel do dono é pior que feature faltando, porque leva a decisão errada. Junto, resolvemos o **canal de suporte** da oficina (WhatsApp) e fechamos as lacunas que estavam marcadas como "pra depois".

**Princípio que atravessa o plano:** o admin existe para o dono **enxergar a verdade do negócio** (receita real, custo real da IA, saúde das oficinas) **sem vazar dado pessoal** das oficinas (LGPD — dado de usuário só em modo suporte, registrado). Primeiro os dois que mexem em **dinheiro/decisão** (Fases 1 e 2), depois o suporte rápido (Fase 3), os acabamentos (4-5) e por último as integrações mais pesadas (6-7).

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma dos planos anteriores (typecheck · lint · build · testes · segurança · 360px), com aprovação do dono **antes** do commit/merge. A numeração de migração continua de onde o PLAN-5 parou: **0032** (Fase 1, `uso_ia.segundos_audio`), **0033** (Fase 6, chamados), **0034** (Fase 7, cupons).

---

## ⚠️ Decisões que mexem no CLAUDE.md — a aplicar dentro de cada fase

Como nos planos anteriores, o CLAUDE.md é atualizado **dentro da fase** que implementa a mudança (o documento nunca descreve algo que ainda não existe no código).

1. **Custo real da IA no `uso_ia` (§6/§11 — "Painel admin").** Parar de gravar `custo: 0`/`corrigido: false` fixos. O servidor calcula o custo de cada chamada (tokens do LLM × preço do Groq + duração do áudio × preço do Whisper) e marca `corrigido=true` quando o cartão é **editado antes de salvar**. → **Fase 1**.
2. **Gerente conta no admin igual conta na cobrança (§7/§11).** MRR, assentos e a ficha da empresa passam a somar `funcionário` **+** `gerente` (igual ao `PAPEIS_PAGOS` da assinatura). → **Fase 2**.
3. **Suporte por WhatsApp (§10 — Navegação/Conta).** Botão **"Falar com suporte"** na tela **Conta** (patrão, funcionário e gerente) abre o WhatsApp oficial do Kambio (**(17) 93618-9694** → `wa.me/5517936189694`). É o canal de contato oficina→Kambio; por isso o admin **não** expõe nome/telefone/e-mail do patrão (decisão de LGPD: dado pessoal só em modo suporte). → **Fase 3**.
4. **Comunicados por segmento (§"Painel admin").** O envio de comunicado passa a aceitar alvo por **segmento** (o banco já guarda isso em `comunicados.publico`), tratando o "Outro". → **Fase 5**.
5. **Chamados abertos pelo app (§"Permissões"/Painel admin).** A oficina pode abrir um **chamado** pela Conta (assunto + prioridade), que aparece no Suporte do admin. O WhatsApp segue como canal rápido; o chamado é o **registro interno** rastreável. → **Fase 6**.
6. **Cupons aplicáveis no Stripe + preço de fundador editável (§7).** O que hoje é só listado/constante passa a valer de verdade no checkout. → **Fase 7**.

> **Decisões de produto já batidas (não reabrir):** (a) o contato do patrão **não** vai pro admin — suporte é via WhatsApp (item 3). (b) A seção "Suporte/Chamados" do admin **fica** e passa a funcionar (item 5), em vez de ser removida.

---

## Ordem de prioridade (racional)

1. **Dinheiro/decisão primeiro:** custo real da IA (Fase 1) e gerente no MRR/assentos (Fase 2) — hoje mostram número errado.
2. **Dor imediata da oficina:** canal de suporte (Fase 3) — rápido, sem backend.
3. **Honestidade do painel:** ficha/visão geral completas (Fase 4) e comunicados por segmento (Fase 5).
4. **Integrações mais pesadas por último:** chamados pelo app (Fase 6) e cupons no Stripe + preço fundador (Fase 7).

---

# BLOCO 1 — Os números que estão errados

## Fase 1 — Custo e correção reais da IA
- **Branch**: `f6-01-ia-custo-correcao`
- **Itens**:
  - **Custo real a partir dos insumos**: hoje `src/app/api/voz/route.ts` grava `custo: 0` fixo. **Decisão de implementação:** o custo de uma chamada é **fração de centavo** — guardar centavos arredondados por linha zeraria o total do mês. Então `uso_ia` passa a guardar os **insumos** (`tokens_entrada`, `tokens_saida` e a **nova** coluna `segundos_audio`) e o **admin calcula o custo sobre os agregados do mês**, arredondando uma vez: **LLM** = `tokens_in × preço_in + tokens_out × preço_out`; **STT (Whisper)** = `segundos_audio × preço_por_hora`. Preços do Groq (USD) + câmbio em constantes ajustáveis. A coluna `uso_ia.custo` fica **obsoleta** (mantida, não usada).
  - **"Corrigido" de verdade**: hoje `corrigido: false` fixo. Define-se **corrigido = o usuário editou o cartão antes de salvar**. A `/api/voz` devolve o `usoIaId` da linha criada; quando o cartão é recalculado (o modal "Corrigir" chama `/api/voz/recalcular`), o servidor marca `corrigido=true` naquela linha.
  - **Admin acende**: "Custo de IA no mês", "Taxa de correção", "Margem (MRR − IA)" e a lista por empresa passam a mostrar valores reais (o código de leitura já existe — ele só lia zeros).
- **Técnica**: novo `src/lib/ia/custo.ts` (preços do Groq + câmbio em constantes + `custoReais`/`custoCentavos(InsumosIa)`, PURO e testável); `src/app/api/voz/route.ts` grava os insumos (tokens + `segundos_audio`) e retorna `usoIaId`; `src/app/api/voz/recalcular/route.ts` aceita `usoIaId` opcional e faz `update uso_ia set corrigido=true`; `src/components/tela-falar.tsx` guarda o `usoIaId` do cartão e o manda no recalcular; `src/lib/ia/cliente.ts` expõe a **duração do áudio** (Whisper `verbose_json` → `duration`); `src/lib/dados/admin.ts` calcula o custo pelos agregados do mês com `custoCentavos`. A duração vem do próprio retorno do Whisper.
- **Onde**: `src/lib/ia/custo.ts` (novo), `src/lib/ia/cliente.ts`, `src/app/api/voz/route.ts`, `src/app/api/voz/recalcular/route.ts`, `src/components/tela-falar.tsx`, `src/lib/dados/admin.ts`, `src/types/supabase.ts`, CLAUDE.md §5/§6.
- **Migração**: **0032** (`uso_ia.segundos_audio int not null default 0`; passo manual do dono no painel do Supabase). *Aditiva e segura (default 0) — desvio do plano original, que previa "nenhuma".*
- **Depende de**: nada.
- **Pronto quando**: uma OS por voz grava `segundos_audio` e tokens em `uso_ia`; editar o cartão antes de salvar marca `corrigido=true`; a tela "Uso da IA" e a ficha mostram custo (dos agregados) e correção reais; a "Margem" deixa de ser igual ao MRR; teste novo de `custoReais`/`custoCentavos` (insumos conhecidos → centavos esperados) passa.

## Fase 2 — Gerente no MRR, assentos e ficha do admin
- **Branch**: `f6-02-gerente-admin`
- **Itens**:
  - **Contagem de assentos**: `carregarEmpresas` conta `funcionário` **+** `gerente` (hoje só `funcionario`), igual ao `PAPEIS_PAGOS` da cobrança — assim MRR e "Funcionário adicional (assinantes)" batem com o que o Stripe cobra.
  - **Ficha mais clara**: a ficha da empresa separa **"X funcionários · Y gerentes"** em vez de só um número.
  - **Visão geral e Planos**: MRR total, "adicionais" e a curva por mês passam a incluir o gerente automaticamente (reusam a mesma contagem).
- **Técnica**: em `src/lib/dados/admin.ts`, a query de `membros` troca `.eq("papel","funcionario")` por `.in("papel", ["funcionario","gerente"])` e agrega por papel; `AgregadoEmpresa`/`EmpresaAdmin` ganham `gerentes` (e `funcionarios` continua só funcionários, pra exibição); `mrrEmpresaCentavos` recebe o total de assentos pagos (func+gerente). `src/lib/admin/metricas.ts` já tem a fórmula certa — só muda o número que entra.
- **Onde**: `src/lib/dados/admin.ts`, `src/lib/admin/metricas.ts` (se preciso ajustar assinatura da função), `src/lib/mock/admin.ts` (tipo `EmpresaAdmin` ganha `gerentes`), `src/app/admin/empresas/[id]/page.tsx`, CLAUDE.md §7/§11.
- **Migração**: **nenhuma**.
- **Depende de**: nada (independente da Fase 1).
- **Pronto quando**: uma empresa PRO com 1 funcionário + 1 gerente mostra MRR = PRO (2 inclusos, 0 adicional) e, com 1 func + 2 gerentes, cobra 1 adicional; a ficha mostra "1 funcionário · 1 gerente"; teste de `admin-metricas` estendido (assentos com gerente) passa.

---

# BLOCO 2 — Suporte e honestidade do painel

## Fase 3 — Suporte por WhatsApp no app do usuário
- **Branch**: `f6-03-suporte-whatsapp`
- **Itens**:
  - Botão **"Falar com suporte"** na tela **Conta** (patrão, funcionário e gerente — todos usam a Conta), abrindo `https://wa.me/5517936189694` em nova aba, com uma mensagem pré-preenchida ("Olá, preciso de ajuda com o Kambio.").
  - Rótulo de acessibilidade, ícone (Lucide), área de toque ≥ 48px, identidade visual.
- **Técnica**: número do suporte numa constante (`src/lib/suporte.ts` com `LINK_WHATSAPP_SUPORTE` + helper de mensagem), pra não espalhar o número; componente/botão na Conta. Sem backend, sem migração.
- **Onde**: `src/lib/suporte.ts` (novo), `src/app/patrao/conta/page.tsx` e `src/app/funcionario/conta/page.tsx` (ou o componente de Conta compartilhado), CLAUDE.md §10.
- **Migração**: **nenhuma**.
- **Depende de**: nada.
- **Pronto quando**: o botão aparece na Conta dos 3 perfis, abre o WhatsApp certo com a mensagem, e funciona em 360px.

## Fase 4 — Ficha e Visão geral honestas
- **Branch**: `f6-04-ficha-admin`
- **Itens**:
  - **Segmento "Outro"**: a lista/ficha buscam e mostram o `segmento_livre` (o texto que o dono digitou) em vez do genérico "Outro".
  - **Detalhe de inadimplência**: a ficha mostra, para empresa `inadimplente`, **há quantos dias** e o **nível de acesso atual** (completo / só leitura / prestes a bloquear), derivado por `nivelAcesso(status, inadimplente_desde)`.
  - **"Último acesso" honesto**: rótulo deixa claro que é a **última OS registrada** (proxy), não login — evita leitura errada.
  - **Limpezas**: corrigir o comentário de `registrarModoSuporte` ("auditoria" → `suporte_acessos`) e deixar claro que o `alcance` do comunicado é **push entregue**.
- **Técnica**: `carregarEmpresas`/`buscarEmpresaAdmin` passam a trazer `segmento_livre` e `inadimplente_desde`; `rotuloSegmento` ganha fallback pro texto livre; a ficha usa `nivelAcesso`/`diasDeInadimplencia` de `src/lib/stripe/acesso.ts`.
- **Onde**: `src/lib/dados/admin.ts`, `src/components/admin/lista-empresas.tsx`, `src/app/admin/empresas/[id]/page.tsx`, `src/lib/rotulos.ts`, `src/server/admin.ts` (comentário), CLAUDE.md §"Painel admin".
- **Migração**: **nenhuma** (`segmento_livre` e `inadimplente_desde` já existem).
- **Depende de**: ideal depois da Fase 2 (mexem na mesma `carregarEmpresas`).
- **Pronto quando**: uma empresa "Outro" mostra o segmento digitado; uma inadimplente mostra "há N dias · só leitura"; "último acesso" está rotulado como proxy; nenhum teste quebra.

## Fase 5 — Comunicados por segmento
- **Branch**: `f6-05-comunicados-segmento`
- **Itens**:
  - O formulário de comunicado (admin) ganha, além de **Todas / Básico / PRO**, o alvo por **segmento** (lista os segmentos existentes, incluindo "Outro").
  - O envio filtra as empresas-alvo por segmento e grava `publico = <segmento>`; o `rotuloPublico` já sabe exibir isso; o sino da oficina (RLS da 0018) já lê por público.
- **Técnica**: ampliar `comunicadoSchema` (`publico`) em `src/server/admin.ts` e a query de empresas-alvo; `src/components/admin/form-comunicado.tsx` com o seletor de segmento; conferir que o filtro do sino cobre segmento.
- **Onde**: `src/server/admin.ts`, `src/components/admin/form-comunicado.tsx`, `src/app/admin/comunicados/page.tsx` (passar a lista de segmentos), CLAUDE.md §"Painel admin".
- **Migração**: **nenhuma** (`comunicados.publico` já é texto livre).
- **Depende de**: nada.
- **Pronto quando**: dá pra enviar um comunicado só pro segmento "oficina de moto" (ou "Outro"); ele aparece no sino só das oficinas daquele segmento; teste do filtro de alvo passa.

---

# BLOCO 3 — Integrações pesadas (por último)

## Fase 6 — Chamados abertos pelo app
- **Branch**: `f6-06-chamados-app`
- **Itens**:
  - A oficina abre um **chamado** pela Conta (assunto + prioridade), que grava em `chamados` e aparece no **Suporte** do admin (hoje a lista existe mas fica sempre vazia porque não há como abrir).
  - O admin pode **mudar o status** do chamado (aberto → respondido → fechado) na tela de Suporte.
  - WhatsApp (Fase 3) segue como canal rápido; o chamado é o **registro rastreável**.
- **Técnica**: RLS/RPC para **membro inserir** chamado só da **própria empresa** (o admin lê via service role, já ok); Server Action `abrirChamado` (checa membro) + `mudarStatusChamado` (checa admin). Form na Conta; ações na tela de Suporte do admin.
- **Onde**: **migração `0033_chamados_app.sql`** (policy de insert por membro + grant; opcional RPC `abrir_chamado`), `src/server/suporte.ts` (novo) + `src/server/admin.ts`, `src/app/patrao/conta` e `src/app/funcionario/conta`, `src/app/admin/suporte/page.tsx`, CLAUDE.md §"Permissões"/Painel admin.
- **Migração**: **0033** (aplicar no painel do Supabase — passo manual do dono).
- **Depende de**: Fase 3 (coerência do suporte).
- **Pronto quando**: um patrão/funcionário abre chamado da própria empresa e ele aparece no admin; um membro **não** abre chamado pra outra empresa (RLS); o admin muda o status; testes de isolamento do chamado passam.

## Fase 7 — Cupons no Stripe + preço de fundador editável
- **Branch**: `f6-07-cupons-stripe`
- **Itens**:
  - **Cupons de verdade**: criar um cupom no admin cria o **coupon/promotion code** no Stripe; o checkout aceita o código; `cupons.usos` reflete o uso real.
  - **Preço de fundador editável**: deixar de ser constante no código — o admin define o valor e ele é aplicado no checkout (via price/cupom de fundador no Stripe).
- **Técnica**: integração Stripe (criar coupon/promo, `allow_promotion_codes` no Checkout, webhook de uso); `cupons` ganha `stripe_coupon_id`/`stripe_promo_id`; preço de fundador guardado em config (nova coluna/linha) e lido no checkout.
- **Onde**: **migração `0034_cupons_stripe.sql`** (campos Stripe em `cupons` + config do preço fundador), `src/lib/stripe/*`, `src/server/admin.ts` (criar cupom), `src/app/api/stripe/webhook/route.ts`, `src/app/admin/planos/page.tsx`, CLAUDE.md §7.
- **Migração**: **0034** (passo manual do dono).
- **Depende de**: nada técnico, mas é a mais pesada (Stripe) — por isso por último.
- **Pronto quando**: um cupom criado no admin desconta no checkout de teste e incrementa `usos`; o preço de fundador editado no admin vale no checkout; webhooks de cupom tratados; testes de Stripe estendidos passam.

---

## Mapa de fases

| Fase | Branch | Foco | Migração | Tipo |
| --- | --- | --- | --- | --- |
| 1 | `f6-01-ia-custo-correcao` | Custo e correção reais da IA (admin acende) | 0032 | 🧱 número errado |
| 2 | `f6-02-gerente-admin` | Gerente no MRR/assentos/ficha | — | 🧱 número errado |
| 3 | `f6-03-suporte-whatsapp` | Botão "Falar com suporte" (WhatsApp) na Conta | — | ✨ feature |
| 4 | `f6-04-ficha-admin` | Ficha/visão honestas (Outro, inadimplência, proxy) | — | ✨ acabamento |
| 5 | `f6-05-comunicados-segmento` | Comunicado por segmento | — | ✨ pequeno |
| 6 | `f6-06-chamados-app` | Abrir chamado pelo app → Suporte do admin | 0033 | 🧱 feature |
| 7 | `f6-07-cupons-stripe` | Cupons no Stripe + preço fundador editável | 0034 | 🧱 maior (Stripe) |

---

> Fonte da verdade do produto: **[PRD.md](PRD.md)**. Em dúvida sobre comportamento, consulte-o antes de inventar.
