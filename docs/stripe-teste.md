# Configurar o Stripe em modo TESTE (passo a passo)

Guia para o dono ligar o pagamento do Kambio **em modo de teste** — pra conseguir
assinar um plano no onboarding sem cobrar cartão de verdade. É o que resolve o
aviso **"Pagamento indisponível no momento"** (ele aparece quando o Stripe ainda
não está configurado no ambiente).

> ⚠️ **Modo teste** usa cartões falsos (ex.: `4242 4242 4242 4242`). Nada é
> cobrado de verdade. Quando for pro ar com cliente pagante, repete tudo isso no
> **modo ao vivo** (live) com as chaves `sk_live_…`.

---

## Parte 1 — Entrar no modo teste
1. Acesse **dashboard.stripe.com** e faça login.
2. No canto superior direito, ligue o botão **"Test mode"** (Modo de teste). A tela
   fica com uma faixa indicando que você está em teste.

## Parte 2 — Criar os 3 produtos
O Kambio tem 3 itens de cobrança. Crie os 3 em **Product catalog → Add product**:

| Produto | Preço | Cobrança |
| --- | --- | --- |
| **Kambio Básico** | R$ 129,90 | Mensal (recurring / monthly) |
| **Kambio PRO** | R$ 179,90 | Mensal (recurring / monthly) |
| **Funcionário adicional** | R$ 29,90 | Mensal (recurring / monthly) |

Para cada um:
1. **Name**: o nome da tabela acima.
2. Em **Price**, escolha **Recurring** e **Monthly**, moeda **BRL**, e digite o valor.
3. **Save**.
4. Depois de salvar, clique no preço criado e **copie o "Price ID"** — começa com
   **`price_…`** (não é o "Product ID" que começa com `prod_`; é o **Price ID**).
   Guarde os 3.

## Parte 3 — Pegar a chave secreta de teste
1. **Developers → API keys** (ainda em Test mode).
2. Copie a **Secret key** — começa com **`sk_test_…`**.

## Parte 4 — (Opcional agora) o webhook
O webhook é o que confirma o pagamento e ativa a oficina. Para testar o fluxo
completo até "assinatura ativa":
1. **Developers → Webhooks → Add endpoint**.
2. **Endpoint URL**: `https://www.kambioai.com.br/api/stripe/webhook`
3. **Events**: selecione os de assinatura/fatura (`checkout.session.completed`,
   `customer.subscription.created/updated/deleted`, `invoice.paid`,
   `invoice.payment_failed`).
4. **Add endpoint** e copie o **Signing secret** — começa com **`whsec_…`**.

## Parte 5 — Cadastrar as variáveis na Vercel
Igual fizemos com a chave do Groq: **Vercel → projeto kambioai → Settings →
Environment Variables**, e adicione (marcando **Production**, e Preview/Development
se quiser testar lá também):

| Key (nome exato) | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | a `sk_test_…` da Parte 3 |
| `STRIPE_PRICE_BASICO` | o `price_…` do Básico |
| `STRIPE_PRICE_PRO` | o `price_…` do PRO |
| `STRIPE_PRICE_FUNCIONARIO` | o `price_…` do Funcionário adicional |
| `STRIPE_WEBHOOK_SECRET` | o `whsec_…` da Parte 4 (se fez o webhook) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | a **Publishable key** (`pk_test_…`) de Developers → API keys |

> Os nomes precisam ser **exatamente** esses — é assim que o código procura
> (`src/lib/stripe/planos.ts` e `src/lib/stripe/cliente.ts`).

## Parte 6 — Reimplantar e testar
1. **Vercel → Deployments →** no deploy de cima, `⋯` → **Redeploy** (a Vercel só
   passa a enxergar as variáveis num deploy novo).
2. Espere ficar **Ready**.
3. Faça um cadastro novo e, no passo **"Escolher plano"**, escolha um plano. Deve
   abrir o Checkout do Stripe. Pague com o cartão de teste **`4242 4242 4242 4242`**,
   qualquer validade futura e qualquer CVC.
4. Se configurou o webhook, a oficina volta **ativa** e o onboarding segue.

Deu erro? Me manda o print — se ainda aparecer "Pagamento indisponível",
geralmente é nome de variável diferente, variável sem o escopo **Production**, ou
faltou o redeploy.
