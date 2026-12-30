# CLAUDE.md — Kambio

Guia técnico para construir o **Kambio**, um SaaS para oficinas que atendem veículos. O **[PRD.md](PRD.md)** manda no comportamento do produto; este arquivo manda na técnica. Em qualquer conflito, o PRD vence no "o quê" e este arquivo detalha o "como". O protótipo é só referência visual.

Leia o PRD inteiro antes de escrever código de uma função. Aqui ficam as regras que valem para **todo** o código.

---

## 1. O que é o Kambio

SaaS multi-tenant onde cada oficina (**empresa**) tem três perfis sobre a mesma base: **patrão** (dono, controla tudo), **funcionário** (registra trabalho, não vê dinheiro) e **admin** (dono do SaaS, painel separado). O diferencial é **registro por voz**: uma frase falada vira uma Ordem de Serviço completa com estoque, lucro e pagamento, sempre confirmada num cartão antes de salvar.

Regra que atravessa tudo: **a IA só interpreta a fala; quem calcula dinheiro, valida e grava é o servidor.** Um erro da IA nunca pode virar número errado salvo sem o usuário ver.

---

## 2. Stack

| Parte | Escolha | Observação |
| --- | --- | --- |
| Linguagem | **TypeScript estrito**, sem `any`, no app e no servidor | `tsconfig` com `strict: true` |
| Framework | **Next.js (App Router)** + React | Server Components por padrão; `"use client"` só onde precisa |
| Hospedagem | **Vercel Pro** | Rotas de servidor + Vercel Cron |
| App instalável | **PWA** (manifesto, ícone, service worker) | Instalar na tela inicial do celular. Só tema claro no MVP |
| Estilo | **Tailwind CSS** | Cores e fontes da Identidade visual como tokens |
| Componentes | **shadcn/ui** ajustado à Identidade visual | |
| Ícones | **Lucide** (traço 2px) | Sem emoji |
| Gráficos | **Recharts** | |
| Forms/validação | **React Hook Form + Zod** | Zod também valida a resposta da IA |
| Banco + Auth + Storage | **Supabase** (Postgres) | Login e-mail/senha; migrações SQL versionadas (Supabase CLI) |
| IA de voz | **Groq** — Whisper-large-v3 (fala→texto) + `openai/gpt-oss-120b` (texto→JSON) | API HTTP OpenAI-compatível |
| Cobrança | **Stripe Billing** | Assinaturas, funcionário adicional, portal do cliente |
| E-mails | **Resend** + **React Email** | |
| Push | **web-push** (VAPID) | Alertas, lembretes, resumo do dia |

**Variáveis de ambiente** (todas as chaves secretas só no servidor):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY        # só server
GROQ_API_KEY                     # só server (IA de voz: Whisper + gpt-oss)
STRIPE_SECRET_KEY                # só server
STRIPE_WEBHOOK_SECRET            # só server
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
RESEND_API_KEY                   # só server
VAPID_PUBLIC_KEY
VAPID_PRIVATE_KEY                # só server
```

Nunca exponha chave de serviço, Groq, Stripe ou Resend no bundle do navegador. Nunca coloque e-mail, nome ou dados do usuário em requisição a serviço externo sem necessidade.

---

## 3. Arquitetura

```
┌─────────────┐     Server Components leem dados direto do Supabase
│  Navegador  │     (sempre sob RLS por empresa_id)
│  PWA/React  │
└──────┬──────┘
       │ ações sensíveis (voz, Stripe, e-mail) → Route Handlers
       ▼
┌─────────────────────┐      ┌──────────┐
│  Next.js na Vercel  │────▶ │   Groq   │  Whisper (fala→texto) + LLM (→JSON)
│  Route Handlers     │────▶ │  Stripe  │  cobrança + webhooks
│  Server Actions     │────▶ │  Resend  │  e-mails
│  Vercel Cron        │────▶ │ web-push │  notificações
└──────────┬──────────┘
           │ service role / RLS
           ▼
     ┌───────────┐
     │ Supabase  │  Postgres + Auth + Storage
     └───────────┘
```

**Princípios:**

1. **Leitura** de dados para montar tela: Server Component lendo Supabase com a chave anon do usuário — passa por RLS. Nunca use service role para montar tela de usuário.
2. **Escrita sensível** (gravar OS, baixar estoque, cobrar, interpretar voz): Route Handler / Server Action no servidor, com cálculo próprio e validação.
3. **Chaves secretas** só em código de servidor. Nunca num Client Component.
4. **Cálculo de dinheiro só no servidor.** A tela só formata.
5. **Toda permissão existe em duas camadas:** no banco (RLS + views) e repetida no servidor. A tela nunca é a única barreira.

---

## 4. Multi-tenant (a regra mais importante)

Um vazamento de dados entre oficinas acaba com o produto. O isolamento mora **no banco**, não na tela.

- Toda tabela de dados de oficina tem a coluna **`empresa_id`** (desde a primeira migração — corrigir depois é caro e arriscado).
- **Row Level Security (RLS) ligado em todas as tabelas.** O Supabase só entrega a uma pessoa as linhas da empresa dela.
- A empresa do usuário sai de `membros` (relação `usuario_id → empresa_id`). As policies usam isso, não um valor vindo do cliente.
- O **funcionário** acessa OS, catálogo e estoque por **views sem as colunas de dinheiro** (`custo`, `custo_total`, `taxa`, `custos_fixos`, `taxas_pagamento`). Ele nunca lê essas colunas, nem por engano de tela.
- O **gerente (PLAN-5 Fase 6)** lê as **tabelas-base COM dinheiro**, como o patrão — as policies de leitura financeira usam **`e_gestor` = patrão OU gerente** (`catalogo_itens`, `ordens_servico`, `os_itens`, `movimentos_estoque`, `auditoria`, `uso_ia`, e o SELECT de `custos_fixos`/`taxas_pagamento`). O **funcionário não mudou**: continua só nas views sem dinheiro. O gerente **não** edita custos fixos/taxas, **não** mexe em cobrança, **não** exclui a empresa, **não** edita o cadastro da empresa e **não** cria/remove outros gerentes (helper `e_gerente` restringe a escrita dele de equipe a linhas `papel = 'funcionario'`). Migrações **0030** (valor do enum `papel`) + **0031** (helpers, policies, RPCs).
- **`empresas` tem permissão por COLUNA** (migração **0054**): o usuário logado só grava o cadastro (nome, cidade, segmento, telefone, garantia, validade, `sku_ativo`, `onboarding_completo`). `plano`, `status_assinatura`, `isento`, `stripe_*` e `logo_path` são **só do servidor** (service role), e oficina nova só nasce pela RPC do onboarding. **Coluna nova em `empresas` nasce fechada**: se a tela precisar gravar, acrescente o `grant update (coluna)` na migração.
- **Equipe só muda pelo servidor** (migração **0055**): o usuário logado **lê** `membros`/`convites` e pode **cancelar** convite; incluir, alterar e excluir vão pela service role, atrás de `alvoDaEquipe` + `podeGerenciar` (`src/server/equipe.ts`, `src/lib/permissoes/equipe.ts`), que conferem empresa e papel. Assim não dá pra reativar gente por fora, sem a cobrança do extra. Reativar e aceitar convite exigem PRO; convite nunca tem papel `patrao`.
- **Admin** não tem acesso aos dados de oficina. O antigo **modo suporte** (leitura registrada) foi **removido** (PLAN-7 Fase 7, migração **0041** derruba `chamados`/`suporte_acessos`) — o suporte é **100% pelo WhatsApp** (card na Conta, PLAN-6 F3). O admin só enxerga os **agregados do painel** (métricas), nunca dado pessoal da oficina.

**Padrão de RLS por tabela** (conceito, ajuste à sintaxe real):

```sql
alter table ordens_servico enable row level security;

-- membro da empresa pode ver as OS da empresa dele
create policy "os_select_por_empresa" on ordens_servico
  for select using (
    empresa_id in (
      select empresa_id from membros
      where usuario_id = auth.uid() and ativo = true
    )
  );
```

**Teste obrigatório antes de cada publicação:** dois usuários de empresas diferentes — nenhum enxerga dado do outro. E um funcionário — não lê nenhuma coluna de custo/lucro. Isso é teste automatizado, não manual.

---

## 5. Modelo de dados completo

Regras gerais:

- **Dinheiro em centavos** (inteiros). Nunca float para dinheiro.
- **Datas no fuso `America/Sao_Paulo`.**
- Toda tabela de oficina tem `empresa_id`, `criado_em`, `atualizado_em`.
- `id` em UUID.

### Tabelas

| Tabela | O que guarda | Campos principais |
| --- | --- | --- |
| `empresas` | Cada oficina assinante | `nome`, `segmento`, `segmento_livre` (texto livre quando `segmento = 'outro'`), `cidade`, `plano`, `status_assinatura`, `stripe_customer_id`, `logo_path` |
| `membros` | Quem acessa cada empresa | `usuario_id`, `empresa_id`, `papel` (`patrao`\|`funcionario`), `ativo` |
| `clientes` | Clientes da oficina | `nome`, `telefone`, `empresa_id` |
| `veiculos` | Veículos dos clientes | `placa` (única por empresa), `marca`, `modelo`, `ano`, `cor`, `km`, `cliente_id`, `empresa_id` |
| `catalogo_itens` | Produtos e serviços | `nome`, `tipo` (`produto`\|`servico`), `custo`, `preco`, `estoque`, `estoque_minimo`, `sinonimos` (array), `dias_para_retorno`, `empresa_id` |
| `ordens_servico` | Cada OS | `veiculo_id`, `cliente_id`, `status`, `total`, `custo_total`, `taxa`, `forma_pagamento`, `parcelas`, `autor_id`, `origem` (`voz`\|`manual`), `transcricao`, `empresa_id` |
| `os_itens` | Itens de cada OS | `os_id`, `item_id` (null se avulso), `descricao`, `quantidade`, `preco`, `custo` |
| `movimentos_estoque` | Entradas/saídas de estoque | `item_id`, `quantidade`, `motivo` (`venda`\|`compra`\|`ajuste`), `autor_id`, `empresa_id` |
| `custos_fixos` | Custos mensais (único lugar de custos) | `nome`, `valor`, `empresa_id` |
| `taxas_pagamento` | Taxas da maquininha | `forma`, `parcelas`, `percentual`, `empresa_id` |
| `fechamentos` | Fechamento de cada dia | `data`, `valores_informados` (jsonb por forma), `diferencas` (jsonb), `autor_id`, `empresa_id` |
| `lembretes` | Lembretes e retornos de cliente | `texto`, `data_hora`, `veiculo_id` (null se não for retorno), `enviado`, `empresa_id` |
| `push_inscricoes` | Celulares que aceitaram push | `usuario_id`, `endpoint`, `chaves` (jsonb), `empresa_id` |
| `auditoria` | Histórico de alterações | `tabela`, `registro_id`, `antes` (jsonb), `depois` (jsonb), `autor_id`, `data`, `empresa_id` |
| `uso_ia` | Cada chamada à IA | `empresa_id`, `tokens_entrada`, `tokens_saida`, `segundos_audio`, `corrigido` (bool). *(`custo` existe mas está **obsoleto** — o custo por chamada é fração de centavo e arredondaria a 0; o admin calcula o custo a partir dos **agregados do mês** — tokens + segundos — via `src/lib/ia/custo.ts`. Migração **0032**, PLAN-6 Fase 1.)* |

### Status de OS

`Orcamento → Em_servico → Pronto → Entregue`. Recusado → `Cancelado` (não entra no faturamento). Pode marcar `Aguardando_peca` durante o serviço. Venda de balcão (sem veículo) nasce já paga/entregue.

### Invariantes que o **banco** garante (não dependa da tela)

1. Funcionário nunca lê `custo`, `custo_total`, `taxa`, `custos_fixos`, `taxas_pagamento` → acesso só por **views** sem essas colunas.
2. **OS paga + baixa de estoque + linha de auditoria = uma única transação.** Ou tudo grava, ou nada.
3. Toda alteração/exclusão em `ordens_servico` e `catalogo_itens` gera linha em `auditoria` por **trigger**. A **edição do cadastro da empresa** (nome/cidade/segmento) também gera auditoria, por trigger próprio em `empresas` (só em UPDATE de campo cadastral — migração 0028, PLAN-5 Fase 4).
4. Lançamento de dia já fechado só pode ser alterado por quem tem papel de **patrão**.
5. Preço lançado por **funcionário** é sempre o do catálogo (o servidor ignora valor falado por ele).

---

## 5b. Cadastro e configuração inicial (onboarding do patrão)

É a **função 1 do App do patrão** (PRD §"App do patrão" §1) e **destrava o resto do sistema**. **Empresa, catálogo e custos/taxas são obrigatórios**; **só o estoque pode ser feito depois** (inclusive pelo funcionário — informar quantidade não revela custo). Acontece logo depois de assinar.

1. **Conta**: nome, celular, e-mail, senha.
2. **Empresa**: nome, cidade, **segmento** (oficina de moto, mecânica, funilaria, estética, troca de óleo, borracharia…). **"Outro" (PLAN-5 Fase 1):** se nenhum segmento serve, o patrão escolhe **"Outro"** e **digita** o próprio (campo obrigatório — bloqueia o avanço se vazio, igual às demais validações). Guarda em `empresas.segmento_livre` com `segmento = 'outro'`; nesse caso o catálogo-modelo começa **vazio** (monta na mão). Migração **0027**.
3. **Catálogo modelo do segmento**: o sistema carrega um catálogo pronto do segmento (serviços + peças comuns). O patrão **não começa do zero** — só ajusta custo e preço e apaga o que não usa. (O catálogo modelo é mantido pelo admin — ver §5 do Painel admin no PRD; carregado na criação da empresa, empresas existentes não são alteradas depois.)
4. **Completar o catálogo**: **digitando** (adicionar/editar itens na mão) agora; **falando** ("pneu 90/90, paguei 100, vendo a 150, tenho 6") a partir da Fase 8 (reusa o pipeline de voz). **Obrigatório.**
5. **Estoque**: quantidade atual e **mínimo** de cada produto (alimenta o alerta de reposição). **Pode ser feito depois** — o patrão pula no onboarding e completa mais tarde; o funcionário pode fazer a contagem (não vê custo).
6. **Custos fixos** (aluguel, funcionários, contador, luz, internet) e **taxas da maquininha**: débito e **crédito em até 12x** (um percentual por nº de parcelas); Pix e dinheiro sem taxa. Vão para `custos_fixos` e `taxas_pagamento`. **Obrigatório.**
7. **Equipe (passo só informativo — PLAN-7 Fase 10):** o onboarding **não convida mais** funcionário. Básico → oferece **upgrade pro PRO** (cobra a diferença **na hora**) + "Continuar sem equipe"; PRO → só explica que o time é montado na **tela Equipe** do app (2 inclusos, extras R$ 29,90/mês cobrados **no aceite**). Convidar/promover/ativar acontece só na seção **Equipe**, nunca aqui.
8. **Primeira venda**: sistema mostra a frase de exemplo e abre o botão Falar.

Pontos de implementação:
- **Sem teste grátis (PLAN-2 Fase 4; renomeado na PLAN-7 Fase 2):** o patrão **escolhe e paga o plano (Básico/PRO) no próprio onboarding**, logo depois de criar a empresa. Sem assinatura ativa (`status_assinatura = 'pendente'` = criada, ainda não assinou — era `'teste'`, renomeado p/ deixar claro que não há trial), **não há acesso** ao app. Ordem: conta → empresa → **escolher plano + pagar** → catálogo → estoque → custos → equipe (informativo) → primeira venda. No passo de equipe: Básico mostra "Assinar o PRO agora" (upgrade cobrado **na hora**) + "Continuar sem equipe"; PRO só explica que o time é montado na tela **Equipe** (2 inclusos + extras a R$ 29,90/mês, cobrados **no aceite** do convite). O convite em si **não** acontece no onboarding.
- Cada item de catálogo guarda **custo** e **preço de venda** desde o cadastro (o lucro é `preço − custo`, calculado no servidor).
- **Despesas do dia a dia NÃO entram aqui** — são lançadas na operação (função 7 do patrão). No onboarding entram apenas **custos fixos mensais** e **taxas**.
- O onboarding tem **estado de progresso** (`empresas.onboarding_completo`): a área do patrão só abre com empresa + catálogo + custos/taxas prontos. O **estoque é pulável** ("fazer depois") e não bloqueia.
- Catálogo **por voz** reusa o **mesmo pipeline de voz/IA** (próxima seção), com intenção de montar itens de catálogo em vez de OS — entra na Fase 8.

---

## 6. Pipeline de voz

Fluxo completo (detalhe no PRD §"Pipeline de voz"):

1. **Gravar** no navegador (MediaRecorder), limite **60 s**.
2. **Enviar** áudio para Route Handler, com token de login. Converter para WAV mono 16 kHz.
3. **Montar contexto** para o LLM: instruções fixas + catálogo da empresa (id, nome, sinônimos) + placas/clientes recentes + data/hora + papel de quem fala.
4. **Transcrever + interpretar**: o Groq transcreve o áudio (`whisper-large-v3-turbo`, **1 vez só**) e o LLM (`gpt-oss-120b` com **Structured Outputs/`json_schema`**) devolve **JSON garantidamente no esquema** (não existe "voltou null/fora do formato"). Só a interpretação repete em caso de falha — nunca re-transcreve. Quando é texto digitado, pula a transcrição. O prompt casa itens por **significado** (não nome exato) e **sempre** extrai a placa falada.
5. **Validar no servidor:**
   - confere JSON contra o **esquema Zod**;
   - confere se cada item existe no catálogo daquela empresa;
   - **placa**: NÃO valida formato (PLAN-2 Fase 8) — sobe em MAIÚSCULAS como foi dita, mesmo fora do padrão; o usuário corrige no cartão;
   - **calcula total, custo, taxa e lucro a partir do catálogo e das taxas** — nunca dos números que a IA devolveu;
   - se quem fala é funcionário, **ignora valor falado** e usa preço do catálogo;
   - marca campos faltantes ou de baixa confiança.
6. **Cartão de confirmação**: campos duvidosos destacados. Funcionário não recebe custo nem lucro.
7. **Confirmar**: servidor grava OS + itens + baixa de estoque + auditoria em **uma transação**.
8. **Registro de uso**: grava em `uso_ia` os **insumos** (`tokens_entrada`, `tokens_saida`, `segundos_audio`) — não o custo pronto. O `corrigido` vira `true` quando o usuário corrige algo no cartão (a rota `voz/recalcular` recebe o `usoIaId` e marca). O **custo em reais** é calculado no admin a partir dos agregados do mês (`custoCentavos` em `src/lib/ia/custo.ts`), arredondando **uma vez** sobre o total — guardar centavos por chamada zeraria o mês (fração de centavo por chamada). Preços do Groq ficam em constantes ajustáveis (`PRECOS_GROQ`).

**Frases que a IA não entendeu (PLAN-7 Fase 6):** quando a **interpretação** falha (erro do LLM, JSON inválido, JSON fora do esquema **depois do retry**), a rota grava **transcrição + motivo + empresa + data** em `frases_nao_entendidas` (service role, best-effort — nunca bloqueia a resposta). Falha de **captura de áudio** (silêncio/mic mudo) **não entra** — não há frase. O `ResultadoIa` (falha) carrega `transcricao?` (`interpretarComRetry` preenche); o admin lê em **Uso da IA** só de **empresa real** (reusa `empresaReal`). Tabela com `empresa_id` + FK `on delete cascade`, **RLS ligada sem policy** + grant só pra `service_role` (igual a `cupons`). Migração **0040**.

**Esquema da resposta da IA** (valide com Zod):

```ts
// intencoes aceitas:
type Intencao =
  | "os_paga" | "os_abrir" | "os_atualizar"
  | "despesa" | "compra_estoque" | "atualizar_custo"
  | "pergunta" | "lembrete";
```

```json
{
  "intencao": "os_paga",
  "transcricao": "Gol placa ABC1D23, troquei pastilha e fiz alinhamento...",
  "veiculo": { "placa": "ABC1D23", "modelo": "Gol", "marca": "VW", "ano": 2015, "km": 45000, "confianca": 0.92 },
  "cliente": null,
  "itens": [
    { "item_id": "pastilha-freio", "quantidade": 1, "custo_avulso": 80 },
    { "item_id": "alinhamento", "quantidade": 1, "custo_avulso": null }
  ],
  "itens_fora_do_catalogo": [],
  "total_falado": 350,
  "pagamento": { "forma": "credito", "parcelas": 2 },
  "status": null
}
```

**Metas e limites:**
- Resposta em até **4 s** depois que a pessoa para de falar.
- Se a IA falhar/demorar: tentar **1 vez** de novo, depois oferecer digitar.
- **Áudio é apagado** depois de processado. Fica só a transcrição, ligada à OS.
- Limite de minutos de voz por plano, controlado por `uso_ia`.

Tudo que funciona por voz **também funciona digitando**.

---

## 7. Cobrança (Stripe)

| Produto no Stripe | Preço | Como entra |
| --- | --- | --- |
| Kambio Básico | R$ 129,90/mês | Item único |
| Kambio PRO | R$ 179,90/mês | Item único, 2 funcionários inclusos |
| Funcionário adicional | R$ 29,90/mês cada | Quantidade = funcionários ativos − 2 |

- **Assinar**: Stripe Checkout → webhook ativa a empresa.
- **Básico → PRO (cobra na hora — PLAN-7 Fase 10):** o upgrade (no onboarding ou na Conta) troca o item e **cobra a diferença proporcional na hora** (`atualizarParaPro` usa `proration_behavior: always_invoice` + `payment_behavior: error_if_incomplete`). Cartão recusado → o Stripe desfaz a troca e a ação devolve erro (segue no Básico).
- **Funcionário extra (cobra no ACEITE, na hora — PLAN-7 Fase 10):** a quantidade de "adicional" acompanha os **funcionários/gerentes ATIVOS** (convite pendente **não** conta mais). Quando a pessoa **aceita** o convite, a rota `api/convite/aceitar` chama `cobrarAssentoExtraNoAceite` **antes** de criar a conta: se for um 3º+ assento pago, cobra na hora; **cartão recusado → o cadastro é abortado** (erro "Não foi possível cadastrar…"), a pessoa **não entra** e a **oficina não é bloqueada** (o dono regulariza e ela tenta de novo). Reativar um 3º funcionário também cobra na hora e, se recusar, **desfaz a reativação**. Desativar/excluir/rebaixar → **credita** na próxima fatura (nunca cobra). Helper único `ajustarAdicionaisNoStripe` (aumento = `always_invoice`+`error_if_incomplete`; redução = `create_prorations`) em `src/server/assinatura.ts`.
- **Trocar cartão/cancelar**: portal do cliente Stripe, aberto pela tela Conta.
- **Falha de pagamento (régua PLAN-7 Fase 4)** → cartão recusado: status **"Em atraso"** (`inadimplente`) + **push na hora** avisando **24h** de prazo (`notificarPagamentoRecusado`, disparado pelo webhook na 1ª recusa). Passadas **24h** sem pagar → **bloqueio** (o app não abre; tela com botão pro portal do Stripe). **Não há mais fase de "só leitura".** O Stripe segue tentando recobrar; quando **desiste (7 dias)**, emite `subscription.deleted` → status **"Cancelada"**. Pagou: acesso volta na hora. **Nenhum dado é apagado** em "Em atraso", "Bloqueada" ou "Cancelada" — só o próprio dono apaga contas (de teste). O bloqueio é **derivado on-read** (`nivelAcesso`/`HORAS_BLOQUEIO` em `src/lib/stripe/acesso.ts`), não depende de cron.
- **Webhooks tratados**: assinatura criada/alterada/cancelada; fatura paga; pagamento falhou.
- **Sempre verificar a assinatura do webhook** (`STRIPE_WEBHOOK_SECRET`) antes de mudar status.
- **Pix**: conta BR só aceita Pix em pagamento único → **assinatura é só cartão**. (Pix/dinheiro/débito/crédito existem como forma de pagamento **das OS**, não da assinatura Kambio.)
- **Conta de cortesia / isenta (PLAN-7 Fase 3):** a coluna `empresas.isento` (boolean, default false) marca uma empresa com **acesso total sem cobrança**, **sem assinatura no Stripe** — é a conta de demonstração do dono (prospecção presencial). Isenta = `nivelAcesso` sempre `"completo"` (4º argumento de `nivelAcesso`/`avisoCobranca` em `src/lib/stripe/acesso.ts`), a régua de inadimplência nunca a bloqueia, o redirect de pagamento do onboarding a ignora, e o **webhook do Stripe nunca mexe no status dela** (`empresaIsenta` em `src/app/api/stripe/webhook/route.ts` barra `payment_failed`/`past_due`/`deleted`). Funciona com ou sem chaves live, então sobrevive ao go-live. Só o dono marca (migração **0039**). O funcionário de uma oficina isenta também opera normalmente.
- **Gerente conta como assento (PLAN-5 Fase 6):** a contagem de adicionais soma `funcionario` **+** `gerente` (`contarFuncionariosAtivos` e `sincronizarAssinaturaFuncionarios` em `src/server/assinatura.ts`). Convidar gerente exige PRO (como funcionário); rebaixar pro Básico desativa funcionários **e** gerentes. Só o patrão mexe em cobrança — o gerente nunca vê o valor do plano nem abre o portal do Stripe.

- **Cupons de desconto (PLAN-6 Fase 7):** o admin cria um cupom na tela **Planos** (código, desconto em **% ou R$**, duração **só o 1º mês / X meses / pra sempre**, validade) e a Server Action `criarCupom` (`src/server/admin.ts`, checa `adminAtual()`) cria o **coupon + promotion code no Stripe** e grava a linha em `cupons` com `stripe_coupon_id`/`stripe_promo_id`. O checkout de assinatura abre com `allow_promotion_codes: true` — **o cliente digita o código** na tela do Stripe (não é aplicado automático). O webhook `checkout.session.completed` incrementa `cupons.usos` via RPC **`incrementar_uso_cupom`** (migração **0034**, service role) para cada promotion code usado (`promosUsadosNaSessao`). Helpers PUROS em `src/lib/stripe/cupons.ts` (`montarParamsCupom`, `rotuloDesconto`, `promosUsadosNaSessao`). `desativarCupom` desliga o promotion code no Stripe (sem novos usos) e tira da lista. **Preço de fundador** segue fora do checkout (só referência no admin) — para dar o desconto, cria-se um cupom. Migração **0034** (`cupons.stripe_coupon_id`/`stripe_promo_id`/`valor_centavos`/`duracao` + RPC). Só o admin mexe em cupons; a tabela `cupons` é só service role.

---

## 8. Tarefas agendadas (Vercel Cron)

- **A cada 1 min** (PLAN-5 Fase 2): enviar lembretes vencidos. (Era 5 min; realtime no segundo exigiria agendador externo — fora do MVP.)
- **18h (Brasília)**: resumo do dia + aviso "Feche o caixa".
- **Todo dia**: alertas de retorno de cliente (troca de óleo, revisão) + régua de cobrança.

**Push de avisos de OS (PLAN-5 Fase 2):** os avisos de **OS paga** e **mudança de status** (funcionário → patrão) saem com **urgência alta** (`web-push` `urgency: 'high'` + `TTL`), pra não serem segurados pelo celular. Os textos mostram **modelo + placa** e, no caso de pagamento, o **valor total** — ex.: "Corsa ABC1D23 — recebido R$ 350,00", "Corsa ABC1D23 agora está Pronto", "Venda no balcão — R$ 350,00" (sem veículo). Builders puros e testados `textoOsPaga`/`textoStatus` em `src/server/notificacoes.ts`.

---

## 9. Identidade visual (tokens Tailwind)

Marinho + laranja. Vermelho **nunca** é cor de marca. Só tema claro no MVP.

```
// cores
principal     #0F2A4A  marinho  (cartão lucro, botões principais, item ativo)
destaque      #E8590C  laranja  (botão Falar, barras, ponto do ícone) — nunca em texto pequeno
fundo         #F3F5F8
superficie    #FFFFFF
texto         #0E1726
texto-2       #556070
linha         #E2E6EC
confirmado    #0B7A4B  verde
atencao       #B54708 sobre #FEF0E6
erro          #B42318 sobre #FEF3F2
```

- **Fontes**: Space Grotesk 700 (títulos e números de dinheiro); Inter 400/500/600 (resto).
- **Tamanhos**: número do painel 40px · título 24px · texto 16px · legenda 13px. Nada < 13px.
- **Botão principal**: marinho, texto branco, altura 52px, cantos 12px.
- **Botão Falar**: círculo laranja 64px, ícone de microfone branco, centro da navegação.
- **Cartões**: brancos, cantos 16px, borda `#E2E6EC`, sem sombra pesada. Cartão de lucro é marinho com texto branco.
- **Logo**: quadrado marinho arredondado, "K" branco Space Grotesk, ponto laranja no canto.
- **Tag de status da OS (PLAN-3 Fase 3):** `entregue` = **verde** (`confirmado`), `cancelado` = **vermelho** (`erro`), demais = cinza. O vermelho aqui é **cor de estado**, não de marca — a regra "vermelho nunca é cor de marca" continua valendo. Helper único: `classeStatus` em `src/lib/rotulos.ts` (Pátio + detalhe da OS).

---

## 10. Navegação e regras de interface

**Sem menu hambúrguer, sem "Mais", sem submenus, sem abas escondidas.** Cada botão da navegação abre **uma tela só**. No celular: barra fixa no rodapé. No computador: barra lateral à esquerda, mesmos botões, mesma ordem.

| Perfil | Barra fixa (nesta ordem) | Fora da barra |
| --- | --- | --- |
| Patrão | Painel · Pátio · **Falar** (centro) · Estoque · Equipe | No topo direito: **Fechamento** (com "Contas do mês" dentro) · **sino** de avisos · ícone de conta → tela Conta |
| Funcionário | Pátio · **Falar** (centro) · Estoque | No topo direito: **sino** de avisos · ícone de conta → tela Conta |
| Admin (computador) | Visão geral · Empresas · Planos · Uso da IA · Comunicados | — |

O **Pátio** (patrão e funcionário) tem duas abas: **OS** e **Orçamento** — a IA roteia pelo status ao registrar. Cada cartão mostra **"Registrado por {funcionário}"** e **"Criada em {data}"**; a aba OS tem um **filtro por status** (em andamento = padrão · em serviço · aguardando peça · pronto · entregue · cancelada). Não há mais bloco "últimos lançamentos" (PLAN-3 Fase 3). Funções do patrão sem botão próprio: **alertas** dentro do Painel; **Fechamento** no topo abriga "Contas do mês" e o "Editar custos"; histórico por busca de placa no topo do Painel/Pátio; lembretes/perguntas pelo botão Falar. O Painel mostra a **meta do mês** (PLAN-3 Fase 5): quanto falta pra pagar as contas do mês e, depois disso, "é lucro" — sempre do mês corrente, independente do filtro de período. O **sino** mostra os comunicados que o admin envia à oficina.

**Falar com suporte (PLAN-6 Fase 3):** a tela **Conta** dos três perfis (patrão, funcionário e gerente) tem um card **"Falar com suporte"** que abre o WhatsApp oficial do Kambio — **(17) 93618-9694** → `wa.me/5517936189694` — em nova aba, com mensagem pré-preenchida. É o canal oficina→Kambio; por isso o admin **não** expõe nome/telefone/e-mail do patrão (LGPD: dado pessoal só em modo suporte). Número numa constante única em `src/lib/suporte.ts` (`LINK_WHATSAPP_SUPORTE` + `linkWhatsappSuporte`); card em `src/components/conta/suporte.tsx`. Sem backend, sem migração.

**Gerente (PLAN-5 Fase 6):** usa as **mesmas telas do patrão** (barra do patrão, com dinheiro) — `rota-por-papel` e os layouts mandam o gerente pra `/patrao/*`. Diferenças: na **Conta** some o card de Assinatura e o de dados (exportar/excluir), e o card **Empresa** fica só-leitura; **Contas do mês** fica só-leitura; a **Equipe** mostra funcionários **e** gerentes só pro patrão (o gerente vê/gerencia só funcionários). Só o **patrão** convida gerente, troca o papel (funcionário↔gerente) e mexe em cobrança/exclusão/cadastro/custos/taxas.

**Histórico de edições (PLAN-5 Fase 5):** no Pátio (os dois perfis) um botão de **relógio** abre a janela **Histórico** — as edições de OS/orçamento (criada/alterada/excluída) com **cores** (verde/âmbar/vermelho), **antes→depois** de status e valor, autor, data/hora, badge "editado por funcionário" e aviso de "após início do serviço", com filtros por **quem editou**, **dia** e **placa**. **Dinheiro (valor/custo) só aparece pro patrão** — o funcionário vê o histórico **sem valor nem custo**; a barreira mora na RPC `historico_os` (SECURITY DEFINER, migração 0029), que fura a RLS só-patrão da `auditoria` mas devolve valor/custo = `null` pra quem não é patrão. O antigo card "Histórico de alterações" **saiu da Conta** (a função passou pro Pátio).

**Regras de UX (valem para toda tela):**

1. No máximo um nível: tela → detalhe (folha por cima) → volta. Botão Voltar sempre visível.
2. Botão Falar em todas as telas de patrão e funcionário.
3. Uma ação principal por tela, em destaque.
4. Área de toque ≥ 48px. Campos com texto 16px (evita zoom do iPhone).
5. Linguagem de dono de oficina: "lucro", "entrou", "saiu", "faltam R$ X". Nunca "receita líquida", "DRE", "margem de contribuição".
6. Dinheiro sempre `R$ 1.234,56`, números importantes grandes.
7. **Nada salva sem o cartão de confirmação.** Depois de salvar, aviso no topo com "Desfazer" por 5 s.
8. Tela vazia diz o que fazer ("Toque em Falar pra registrar sua primeira OS").
9. Erro em português simples, sem código técnico.
10. Enquanto carrega: **esqueleto** da tela, nunca tela branca.
11. Celular primeiro: funciona em **360px** de largura.
12. Contraste ≥ 4,5:1; rótulo de acessibilidade em todo botão só-ícone.

---

## 11. Permissões por perfil (resumo)

O funcionário **lança e consulta**; só o patrão **vê dinheiro e muda regras**; o admin só entra em **modo suporte** (leitura, registrado).

- Funcionário: registra OS/venda por voz, abre OS e muda status, vê **preço de venda** (não custo/lucro), informa custo de peça que ele comprou, consulta estoque **sem custo**, **avisa falta** (não ajusta estoque), corrige **só os próprios** lançamentos **até o fechamento**, nunca exclui. **SKU (PLAN-4 Fase 1):** quando o patrão liga o controle por peça/aplicação, o funcionário também **cadastra/edita a peça por carro/ano** (aplicação, código, **preço de venda**, estoque) — **nunca custo nem lucro**, e **não exclui**. A escrita passa pelo RPC `salvar_variante_funcionario` (SECURITY DEFINER), que grava sem tocar no `custo` (nasce 0 no cadastro, preservado na edição); o liga/desliga do SKU continua **só do patrão**. **Item do catálogo (PLAN-7):** o funcionário também **adiciona** produto/serviço ao catálogo pela tela de Estoque — **mesmo formulário do patrão, sem o campo de custo** (nunca vê/define custo). Só **inclusão**: ele não edita preço de item existente nem exclui. A escrita passa pelo RPC `adicionar_item_funcionario` (SECURITY DEFINER), que grava com `custo = 0` (o patrão/gerente preenche depois). Migração **0045**.
- Patrão: tudo acima + custo/lucro, catálogo, ajuste de estoque, painel financeiro, fechamento, corrigir/excluir qualquer lançamento, convidar/desativar funcionários, custos fixos e taxas, assinatura.
- **Gerente (PLAN-5 Fase 6):** um **quase-patrão**. Vê custo/lucro, painel, fechamento, catálogo (inclusive **peça por carro/ano** — as policies de `catalogo_variantes` são `e_gestor`, migração **0045**; só o patrão liga/desliga o SKU), estoque e histórico (com dinheiro); **edita/exclui qualquer OS** como o patrão (dia já fechado segue **só-patrão**, trigger `bloquear_dia_fechado`); gerencia **funcionários** (convida/ativa/desativa/exclui). **NÃO**: assinatura/cobrança, excluir a empresa, criar/remover **outros gerentes**, editar **custos fixos/taxas** (só vê) e editar o **cadastro da empresa** (só vê). A barreira mora no banco (`e_gestor`/`e_gerente` nas policies — migrações **0030/0031**: a de equipe só deixa o gerente mexer em linhas `papel = 'funcionario'`) **e** repetida no servidor (`src/server/equipe.ts`, `src/server/assinatura.ts`, Conta/Custos só-leitura). **Trocar papel funcionário↔gerente** e **convidar gerente** são **só do patrão** (`alterarPapelMembro`, `criarConvite` com papel). O gerente usa o pipeline de voz como patrão (vê dinheiro, usa o valor falado).
- Admin: planos, cupons; **não acessa os dados da oficina** — o modo suporte foi removido (PLAN-7 F7); o suporte é pelo WhatsApp.

A tabela completa está no PRD §"Permissões por perfil". **Toda permissão é checada no banco (RLS/views) E no servidor.**

**Compra sob demanda (PLAN-4 Fase 3):** quem compra a peça na autopeças registra o **custo pago na peça** por 3 caminhos: (a) **na fala** ("paguei 80 na peça" → `custo_avulso`); (b) **no editor** (campo "Paguei na peça R$" por item no `ModalCorrigir`, usado na voz e no Pátio); (c) "comprei a peça por X" na voz vira a OS/orçamento com esse custo. O **funcionário informa o custo** da peça que comprou (grava em `os_itens.custo`) mas **nunca vê custo/lucro** no cartão/editor. O custo pago **sobrepõe** o custo do catálogo só naquela OS; a margem (`preço − custo`) é calculada no servidor e aparece no painel. Esse perfil **não precisa de saldo de estoque** — a peça nasce e sai na mesma OS (funciona com ou sem SKU).

**Editar empresa (PLAN-5 Fase 4):** o card **Empresa** na Conta é **editável só pelo patrão** — nome, cidade e segmento (com texto livre quando "Outro"). A escrita passa pela Server Action `atualizarEmpresa` (`src/server/empresa.ts`), que **checa papel = patrão no servidor** além da RLS (`empresas_update` usa `e_patrao(id)` — funcionário nem altera a linha). A alteração entra na **auditoria** pelo trigger `trg_auditoria_empresas` (migração 0028). Termos de Uso e Política de Privacidade (`/termos`, `/privacidade`) cobrem a LGPD e refletem a IA atual (**Groq**, áudio apagado após processar).

**Painel admin — ficha honesta (PLAN-6 Fase 4):** a lista e a ficha da empresa mostram o **segmento que o dono digitou** quando é "Outro" (helper `rotuloSegmentoCom(segmento, segmentoLivre)` em `src/lib/rotulos.ts`; `carregarEmpresas` traz `segmento_livre`). Para empresa **inadimplente**, a ficha abre um card **Cobrança** com **há quantos dias** (`diasDeInadimplencia`) e o **nível de acesso atual** (`nivelAcesso` — completo / bloqueado), derivado da régua em `src/lib/stripe/acesso.ts` (traz `inadimplente_desde`). O campo **"Última OS registrada"** (antes "Último acesso") deixa claro que é **proxy de atividade**, não hora de login. Limpezas: o `alcance` do comunicado é rotulado como **aparelhos avisados** (push entregue), e o comentário de `registrarModoSuporte` aponta para **`suporte_acessos`** (log LGPD), não `auditoria`. Sem migração (as colunas já existem).

**Empresas só com clientes reais + ficha limpa (PLAN-7 Fase 5):** a lista de **Empresas** do admin mostra só empresa **real** — tem **patrão ativo** (dono/e-mail) **e** (já passou pelo Stripe **ou** é `isento`/cortesia). Esconde as órfãs e contas de teste (helper `empresaReal` em `src/lib/dados/admin.ts`; `carregarEmpresas` traz `stripe_customer_id` e o conjunto de patrões ativos). A **ficha** perdeu o bloco **"Ações"** (componente `acoes-empresa.tsx` removido; as actions `bloquear/desbloquear/definirStatus` saíram — a régua é automática): fica só as **informações** + o card **Monitor da IA**. **"Cliente desde"** mostra a **data** de criação da empresa (não mais a contagem de dias). Sem migração.

**Remover Suporte + Modo suporte (PLAN-7 Fase 7):** a seção **Suporte** do admin (chamados) e o **Modo suporte** (acesso só-leitura registrado à oficina) foram **removidos por completo** — o suporte é 100% pelo WhatsApp (card na Conta, PLAN-6 F3). Saíram: as páginas `admin/suporte` e `admin/empresas/[id]/suporte`, o item "Suporte" do menu (`perfis.ts`), `listarChamados` (`dados/admin.ts`), `registrarModoSuporte` (`server/admin.ts`), `Chamado`/`chamadosMock` (`mock/admin.ts`) e os tipos das duas tabelas em `types/supabase.ts`. A Política de Privacidade §6 passou a dizer que o Kambio **não acessa** os dados da oficina (suporte a pedido, pelo WhatsApp). Migração **0041** derruba `chamados` e `suporte_acessos` (nada mais as referencia).

**Gestão de comunicados + regra do novo usuário (PLAN-7 Fase 8):** a lista de comunicados do admin ganhou **editar / excluir / reenviar** (componente client `src/components/admin/lista-comunicados.tsx`; Server Actions `editarComunicado`/`excluirComunicado`/`reenviarComunicado` em `src/server/admin.ts`, todas checam `adminAtual()`). **Editar** muda título/texto/público **sem** reenviar push nem mexer no `enviado_em`. **Reenviar** re-dispara o push às empresas-alvo com acesso e seta `enviado_em = agora` (o push de criar e de reenviar sai pelo helper `dispararComunicado`). **Excluir** apaga a linha (some do admin e do sino). **Regra do novo usuário:** um comunicado **só aparece pra quem já era membro quando foi enviado** — a RLS `comunicados_select_membro` (migração **0042**, via `ALTER POLICY`) acrescenta `m.criado_em <= comunicados.enviado_em`. Como a RLS é quem entrega ao sino (`listarAvisos` lê com a chave do usuário), a regra mora lá; ao **reenviar**, quem entrou depois do 1º envio passa a ver (novo `enviado_em`). `listarComunicados` passou a trazer `corpo` + `publicoRaw` (pro editor); `comunicadosMock` morto removido.

**Comunicados por segmento (PLAN-6 Fase 5):** o formulário de comunicado do admin manda, além de **Todas / Básico / PRO**, por **segmento** (lista de `SEGMENTOS` em `src/lib/rotulos.ts`, incluindo "Outro"). O envio grava `comunicados.publico = <segmento>` e filtra as empresas-alvo (com acesso) pelo helper **PURO** `empresaNoPublico(publico, {plano, segmento})` em `src/lib/admin/comunicado.ts` — **mesma regra** da RLS `comunicados_select_membro` (migração 0018: `publico = 'todas'` OU bate plano OU bate segmento), que é quem entrega o aviso ao sino da oficina. Público validado no servidor por `publicoValido` (schema Zod). Sem migração (`comunicados.publico` já é texto livre).

**Editar OS/orçamento (PLAN-3 Fase 4):** clicar numa OS (os dois perfis) abre o detalhe; o botão **Editar** abre o mesmo modal da voz (placa, quantidade, pagamento, **adicionar item do catálogo**). O servidor **recalcula** total/custo/taxa/lucro e grava via a função transacional **`atualizar_os`** (estorna estoque dos itens antigos → troca itens → baixa o novo → auditoria pelo trigger). Funcionário edita **só os próprios** lançamentos e **não em dia fechado** — barrado na rota `api/os/editar` **e** no banco (checagem de autoria na RPC + trigger `bloquear_dia_fechado`); e nunca vê custo/lucro (detalhe e editor via views).

---

## 12. Estrutura de pastas

```
d:\KAMBIOAI\
├─ CLAUDE.md
├─ PRD.md
├─ next.config.ts
├─ tailwind.config.ts            # tokens de cor/fonte da Identidade visual
├─ tsconfig.json                 # strict: true
├─ package.json
├─ .env.local                    # NÃO commitar
├─ public/
│  ├─ manifest.json              # PWA
│  ├─ sw.js                      # service worker
│  └─ icons/
├─ supabase/
│  ├─ migrations/                # SQL versionado (Supabase CLI)
│  │  ├─ 0001_tabelas.sql
│  │  ├─ 0002_rls.sql
│  │  ├─ 0003_views_funcionario.sql
│  │  ├─ 0004_triggers_auditoria.sql
│  │  └─ 0005_seed_oficina_moto.sql   # dados de exemplo
│  └─ seed/
├─ src/
│  ├─ app/
│  │  ├─ (auth)/                 # login, cadastro, convite
│  │  ├─ (patrao)/               # Painel, Estoque, Fechamento, Equipe, Conta
│  │  ├─ (funcionario)/          # Pátio, Estoque, Conta
│  │  ├─ (admin)/                # Visão geral, Empresas, Planos, Uso da IA, Suporte, Comunicados
│  │  ├─ api/
│  │  │  ├─ voz/route.ts         # pipeline de voz (Groq: Whisper + LLM)
│  │  │  ├─ stripe/webhook/route.ts
│  │  │  ├─ cron/                # lembretes, resumo-dia, retornos, cobranca
│  │  │  └─ push/
│  │  ├─ layout.tsx
│  │  └─ globals.css
│  ├─ components/
│  │  ├─ ui/                     # shadcn/ui ajustado
│  │  ├─ navegacao/              # barra fixa por perfil
│  │  ├─ botao-falar/
│  │  ├─ cartao-confirmacao/
│  │  ├─ valor-reais/            # Intl.NumberFormat('pt-BR')
│  │  ├─ estado-vazio/
│  │  └─ aviso-desfazer/
│  ├─ lib/
│  │  ├─ supabase/               # client (browser) e server
│  │  ├─ ia/                     # prompt, schema Zod da resposta, cliente Groq
│  │  ├─ dinheiro/               # centavos ↔ reais, cálculo de lucro/taxa (SERVIDOR)
│  │  ├─ placa/                  # validação Mercosul/antigo
│  │  ├─ stripe/
│  │  ├─ email/                  # React Email + Resend
│  │  └─ permissoes/             # checagem repetida no servidor
│  ├─ server/                    # Server Actions / lógica de escrita
│  └─ types/                     # tipos compartilhados
└─ tests/
   ├─ isolamento-empresas.test.ts
   ├─ funcionario-sem-custo.test.ts
   ├─ calculo-lucro-taxa.test.ts
   ├─ schema-ia.test.ts
   └─ stripe-webhooks.test.ts
```

---

## 13. Convenções de código

1. **TypeScript estrito, sem `any`.** Tipos derivados do schema do banco sempre que possível.
2. **Toda permissão no banco (RLS + views) e repetida no servidor.** A tela nunca é a única barreira.
3. **Dinheiro em centavos inteiros. Cálculo só no servidor.** Na tela, formatar com `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`.
4. **Chaves secretas só em rotas/código de servidor.** Jamais num Client Component.
5. **Todos os textos da interface em pt-BR**, no tom das regras de UX.
6. **Componentes reaproveitáveis desde o começo**: navegação por perfil, botão Falar, cartão de confirmação, valor em reais, estado vazio, aviso com Desfazer.
7. **Migrações SQL versionadas** + dados de exemplo de uma oficina de moto (catálogo, 3 veículos, OS dos últimos 7 dias).
8. **Server Components por padrão.** `"use client"` só onde há estado/interação.
9. **Validação com Zod** em toda entrada de dados (forms e resposta da IA).
10. **Datas sempre em `America/Sao_Paulo`.**
11. Nomes de tabela/coluna em **português** (como no modelo de dados). Código em inglês onde for idiomático, mas domínio em português para casar com o banco.
12. **Senha forte no cadastro (PLAN-3 Fase 2):** toda conta nova (patrão e funcionário) exige **8+ caracteres com 1 maiúscula, 1 número e 1 caractere especial**. Regra única em `src/lib/validacao/senha.ts` (`senhaForte`), reusada na checklist em tempo real do formulário e na validação de servidor. **Barreira de provedor:** a **política de senha do Supabase Auth** (ligada no painel: mín. 8 + minúsculas/maiúsculas/dígitos/símbolos) vale para **`signUp` (patrão) E `admin.createUser` (funcionário)** — inclusive nos testes, cujo usuário usa uma senha forte. **Barreira em código:** a rota `api/convite/aceitar` também valida com `senhaForte` (defesa em profundidade + erro em pt-BR, já que o Supabase responde em inglês).

**Testes automáticos mínimos** (devem passar antes de publicar):
- isolamento entre duas empresas;
- funcionário sem acesso a custo/lucro;
- cálculo de lucro e taxa;
- validação do JSON da IA;
- webhooks do Stripe.

**Uma tela só está pronta quando:**
- funciona em 360px e no computador;
- tem estado vazio, carregando (esqueleto) e erro;
- segue a Identidade visual e as regras de UX;
- respeita a tabela de Permissões, testada com um patrão e um funcionário.

---

## 14. Ordem de construção

1. **Base**: Next.js, Tailwind com tokens, PWA, navegação fixa por perfil.
2. **Supabase**: tabelas, RLS, views do funcionário, triggers de auditoria, dados de exemplo.
3. **Login**, cadastro da empresa, **onboarding do patrão** (ver §5b: catálogo modelo do segmento, estoque, custos fixos e taxas).
4. **Botão Falar**, pipeline de voz, cartão de confirmação (com opção de digitar).
5. **OS e pátio**, histórico por placa, estoque, despesas.
6. **Painel** com filtros, Contas do mês, alertas.
7. **Fechamento do dia.**
8. **Equipe**: convite, permissões, telas do funcionário.
9. **Stripe**: planos, checkout, portal, webhooks, régua de cobrança.
10. **Lembretes, push, Vercel Cron.**
11. **Painel admin.**

---

## 15. Decisões tomadas e Fora do MVP

**Decisões já batidas (não reabrir sem pedir):**
- **IA de voz**: **Groq** (PLAN-2 Fase 8) — **Whisper-large-v3** transcreve (fala→texto) e **`openai/gpt-oss-120b`** interpreta (texto→JSON, modo JSON). *Trocamos o Gemini porque, para contas novas, ele ficava sobrecarregado e **pendurava a conexão** → "não entendi". O Groq respondeu rápido nos testes, Whisper é ótimo em pt-BR/placa, e é barato (free tier generoso).* API HTTP OpenAI-compatível (`api.groq.com/openai/v1`), via `fetch`, sem SDK. Modelos por env (`GROQ_MODELO`, `GROQ_MODELO_STT`). O `@google/genai` ficou sem uso (pode remover depois). Para digitação, pula a transcrição e vai direto no LLM. *(Nota: OpenAI gpt-4o-transcribe/gpt-4o-mini chegou a ser testado, mas o dono preferiu o Groq.)*
- **Despesas**: a feature de despesas foi **removida** (PLAN-2 Fase 6, M2.3). "Contas do mês" (`custos_fixos`) é o único lugar de custos; não há lançamento de despesa por voz nem por tela.

- **PDF de orçamento/OS (PLAN-3 Fase 7):** comprovante visual gerado **no servidor** (`@react-pdf/renderer`, grátis) com SÓ valores de venda — **nunca** custo/taxa/lucro (o helper `montarComprovante` nem os recebe; o funcionário também gera, com preços de venda). Botão "Gerar PDF" no cartão da voz. NÃO é nota fiscal (sem SEFAZ) — por isso não cai no "fora do MVP". Logo da oficina no **Supabase Storage** (bucket público `logos`, `empresas.logo_path`), upload/exclusão via `api/logo` (service role atrás de checagem de membro) — a escrita no Storage não depende de RLS de objeto.

- **Recibo de entrega + código nos PDFs (PLAN-4 Fase 4):** o `montarComprovante` tem `tipo` (`orcamento` | `os` | `recibo`) e cada item leva o **código da peça** (variante/SKU) quando há — sempre lado de venda, **nunca** custo/taxa/lucro. O **recibo de entrega** é o mesmo motor de PDF com carimbo "RECIBO DE ENTREGA", gerado por `api/pdf` com `{ osId, recibo: true }` **só quando a OS está `entregue`**; botão "Recibo de entrega" no detalhe da OS (os 2 perfis), e o funcionário também gera. NÃO é nota fiscal.

- **Relato e observações da OS (PLAN-11 Fase 4):** `ordens_servico.relato` e `observacoes` (opcionais, até 1000 letras, migração **0056**) são digitados no detalhe da OS pelos 3 perfis, com as regras de edição da OS; a escrita passa pela RPC `salvar_anotacoes_os`. **O cliente lê:** o relato sai no orçamento e na OS; as observações saem também no recibo. **Texto no PDF:** as fontes embutidas só têm o alfabeto latino, e caractere fora delas (emoji, "→", quebra de linha) derruba o documento; `gerarPdfBuffer` limpa todos os campos com `limparTextos` (`src/lib/pdf/texto.ts`).

- **Nota fiscal — integração aberta, Opção B (PLAN-9):** o Kambio **não emite** nota — ele repassa os dados da **OS entregue** (só valores de **venda**; **nunca** custo/taxa/lucro — o `montarPayloadFiscal` em `src/lib/fiscal/payload.ts` nem os recebe) pro sistema fiscal que a oficina já usa, que emite e **devolve** número/série/chave/PDF/XML. Config em **Conta → Nota fiscal** (só **gestor** — patrão/gerente): liga/desliga, modo **push** (webhook assinado) e/ou **pull** (API REST), dados do emitente, e **gera a API key + segredo** (mostrados 1x; no banco fica só o **hash** da key e o segredo **cifrado**). Gatilho = botão **"Enviar para nota fiscal"** na OS entregue (os **3 perfis**; o pacote não tem custo). **Push** = `POST` assinado **HMAC-SHA256** no header `x-kambio-assinatura` (helper puro `assinarHmac`). **Pull/callback** = `GET /api/fiscal/v1/pendentes`, `GET /api/fiscal/v1/os/:id`, `POST /api/fiscal/v1/os/:id/retorno`, autenticados por **API key** (hash, `autenticarApiKey`) e **escopados à empresa da chave** (isolamento) + rate limit por empresa. Cancelar OS já enviada → evento de **cancelamento** (o Kambio só **avisa**; não cancela a nota — é ação fiscal com prazo legal). Tabelas `fiscal_config` · `fiscal_segredos` (só service-role) · `fiscal_eventos` (um por envio; escrita só pelo servidor) — migração **0049**; segredo do webhook cifrado na **0050**. O **card "Nota fiscal"** na OS mostra número/série/chave + links PDF/XML (helper puro `estadoCartaoFiscal`); **documentação da API** fica num card dobrável dentro de Integrações (é referência pro integrador do sistema fiscal da oficina — não precisa ser lida pelo dono). **Fora desta fase:** conectores nativos de outras plataformas (ContaAzul/Omie/Tiny…) e Kambio-emissor-as-a-service (certificado/cobrança por nota). Detalhe: `PLAN-9.md`. **O conector nativo da Bling foi feito na PLAN-10** (abaixo).

- **Nota fiscal — conector NATIVO Bling, multi-provedor (PLAN-10):** a PLAN-9 vira a **base** e ganha um irmão. A arquitetura é **multi-provedor**: `fiscal_config.provedor` (enum `fiscal_provedor` = `aberto` | `bling`, **default `aberto`**, migração **0051**) decide o ramo do `despacharEmissao` em `src/lib/fiscal/envio.ts` — `aberto` = integração webhook/API (PLAN-9, a **Opção B** pra quem não usa plataforma suportada); `bling` = **conector nativo** (o Kambio manda a **Bling emitir** a **NFC-e** — nota de balcão/consumidor, modelo 65). **O Kambio segue ISENTO de emitir** — só repassa o pacote `montarPayloadFiscal` (só venda, **nunca** custo/taxa/lucro) e a Bling assume o fiscal. **Conectar** em Conta → Nota fiscal (card "Conectar com a Bling", **só gestor**): **OAuth2 authorization code** — o Kambio registra **um app** (env `BLING_CLIENT_ID`/`BLING_CLIENT_SECRET`, uma vez) e cada oficina **autoriza a sua conta**. `GET /api/fiscal/bling/conectar` (redirect com `state` assinado por HMAC que amarra à empresa, anti-forja, expira 10 min) → `GET /api/fiscal/bling/callback` (troca `code`→token, **cifra** access/refresh em `fiscal_segredos` — colunas `bling_*`, só service-role — e liga `provedor='bling'`+`ativo`). O token **renova sob demanda** pelo refresh (`tokenBlingValido`) antes de cada emissão; `desconectarBling` limpa e volta pra `aberto`. **Emissão (NFC-e, PLAN-10 Fase 7):** o conector emite **NFC-e** (modelo 65) — a nota de balcão. **Trocamos NF-e→NFC-e porque a NFC-e dispensa o endereço do destinatário** ("CPF na nota" basta); a NF-e (modelo 55) exigia endereço/CFOP e **travava** a emissão. `mapearNfceBling` (puro) traduz o pacote → corpo da NFC-e (**só itens produto**; serviço fica pra NFS-e; **destinatário só quando há CPF/CNPJ** — sem documento = consumidor não identificado, e NFC-e não pede endereço); `despacharBling` pega token → `POST /nfce` → `POST /nfce/{id}/enviar` → lê número/série/chave/PDF/XML → grava em `fiscal_eventos` (o mesmo card e botão "Enviar para nota fiscal" da PLAN-9, reuso total). **Trava anti-duplicata:** se a OS já tem nota confirmada, não cria outra; e o "já existe nota com este XML" da Bling vira mensagem clara. `mapearNfeBling` segue no código (testado) **reservado pra NF-e de cliente PJ** no futuro. **CPF/CNPJ do destinatário:** coluna `clientes.cpf` (0051) + campo "CPF/CNPJ do cliente (na nota)" no card da OS (os 3 perfis, qualquer membro; vazio = consumidor não identificado). **Cancelar** OS já emitida → o Kambio só **registra o aviso** (cancelar a nota é ação fiscal com prazo legal, feita na Bling). **Setup fiscal (certificado A1, impostos por produto, NCM) é da oficina na Bling** — o conector não gerencia; o teste roda em **Homologação**. **Fora desta fase:** NFS-e (serviço) e NF-e modelo 55 (cliente PJ) pela Bling, e outras plataformas (ContaAzul/Omie/Tiny), uma por vez depois, no mesmo motor. **O formato HTTP exato da API v3 da Bling fica "a confirmar" contra respostas reais** (endpoints/corpo centralizados em `src/lib/fiscal/bling/constantes.ts`). Detalhe: `PLAN-10.md`.

**Fora do MVP (não construir agora):** comissão por funcionário · app nas lojas · consulta de modelo pela placa · leitura de extrato bancário/maquininha · multi-unidade por empresa · link de avaliação no Google · uso offline.

---

> Fonte da verdade do produto: **[PRD.md](PRD.md)**. Em dúvida sobre comportamento, consulte-o antes de inventar.
