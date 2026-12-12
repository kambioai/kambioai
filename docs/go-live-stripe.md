# Go-live do Stripe: de TESTE para AO VIVO (passo a passo)

PLAN-7 **Fase 10**. Guia pro dono trocar o pagamento do Kambio do **modo teste**
(cartão `4242…`, nada é cobrado) pro **modo ao vivo / live** (`sk_live_…`,
cartão de verdade, dinheiro de verdade). É o último passo do PLAN-7.

> ⚠️ **Isto mexe com cobrança real.** Faça com calma, um passo de cada vez.
> Nada aqui é código — é tudo no painel do Stripe e no painel da Vercel. Depois
> de pronto, cliente pagante consegue assinar de verdade.

**O que NÃO muda / não quebra:**
- A conta de cortesia **"oficina do zayia"** (`isento = true`) **continua com
  acesso total sem pagar** — ela funciona sem assinatura no Stripe, então
  sobrevive à troca de chaves (PLAN-7 Fase 3). Não precisa fazer nada com ela.
- O app **não precisa de deploy de código** — só trocar variáveis e redeployar.

---

## Resumo (a ordem certa)
1. **Ativar a conta** Stripe (sair do modo "teste only").
2. Entrar no **modo Live** (desligar o "Test mode").
3. **Recriar os 3 produtos/preços** no Live e pegar os novos `price_…`.
4. **Criar o webhook Live** apontando pro site e pegar o `whsec_…`.
5. **Pegar as chaves Live** (`sk_live_…` e `pk_live_…`).
6. **Trocar as 6 variáveis na Vercel** (Production) e **redeploy**.
7. **Testar** com um cartão real (e estornar/cancelar, se quiser).

> ⚠️ **Teste e Live são dois mundos separados no Stripe.** Produtos, preços,
> webhooks, cupons e clientes criados no teste **NÃO** existem no Live. Por isso
> a gente recria tudo no Live. (Os IDs de teste param de funcionar quando a chave
> vira `sk_live_…`.)

---

## Parte 1 — Ativar a conta Stripe
Sem ativar, o Stripe só deixa usar o modo teste.
1. Em **dashboard.stripe.com**, procure o aviso **"Activate account"** /
   **"Ativar conta"** (topo ou menu).
2. Preencha os dados do negócio (CNPJ ou CPF, endereço, conta bancária pra
   receber os repasses, etc.). É o Stripe te conhecendo pra poder te pagar.
3. Espere a confirmação de que a conta está ativa pra receber pagamentos.

## Parte 2 — Entrar no modo Live
- No canto superior, **desligue** o botão **"Test mode"**. A faixa de "teste"
  some. Agora tudo que você criar é de verdade.

## Parte 3 — Recriar os 3 produtos/preços (no Live)
Dois caminhos — escolha um:

**Caminho A (na mão, no painel)** — igual ao guia de teste, mas em Live:
Em **Product catalog → Add product**, crie os 3:

| Produto | Preço | Cobrança |
| --- | --- | --- |
| **Kambio Básico** | R$ 129,90 | Recurring / Monthly / BRL |
| **Kambio PRO** | R$ 179,90 | Recurring / Monthly / BRL |
| **Funcionário adicional** | R$ 29,90 | Recurring / Monthly / BRL |

Pra cada um, depois de salvar, **copie o "Price ID"** (começa com **`price_…`**,
não é o `prod_…`). Guarde os 3.

**Caminho B (automático, pelo script)** — mais rápido e sem errar valor:
1. No `.env.local`, ponha **temporariamente** a chave **`sk_live_…`** em
   `STRIPE_SECRET_KEY`.
2. Rode na raiz do projeto:
   ```
   node scripts/stripe-setup.mjs
   ```
3. O script avisa em **que modo está** (TESTE/LIVE) e, no fim, imprime as 3
   linhas `STRIPE_PRICE_...=price_...` já prontas pra colar. Ele é idempotente:
   se rodar de novo, reaproveita os produtos (não duplica).

## Parte 4 — Criar o webhook Live
O webhook é o que confirma o pagamento e **ativa a oficina**. Teste e Live têm
webhooks separados, então crie um novo em Live:
1. **Developers → Webhooks → Add endpoint** (confira que está em **Live**).
2. **Endpoint URL**: `https://www.kambioai.com.br/api/stripe/webhook`
3. **Events** — selecione **exatamente estes 6** (é o que a rota trata):
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
4. **Add endpoint** e copie o **Signing secret** — começa com **`whsec_…`**.

## Parte 5 — Pegar as chaves Live
Em **Developers → API keys** (em Live):
- **Secret key** → `sk_live_…`
- **Publishable key** → `pk_live_…`

## Parte 6 — Trocar as variáveis na Vercel e redeploy
**Vercel → projeto kambioai → Settings → Environment Variables.** Edite/atualize
estas **6**, todas no escopo **Production** (os nomes têm que ser exatos):

| Key (nome exato) | Novo valor (Live) |
| --- | --- |
| `STRIPE_SECRET_KEY` | `sk_live_…` (Parte 5) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | `pk_live_…` (Parte 5) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` (Parte 4) |
| `STRIPE_PRICE_BASICO` | `price_…` do Básico (Parte 3) |
| `STRIPE_PRICE_PRO` | `price_…` do PRO (Parte 3) |
| `STRIPE_PRICE_FUNCIONARIO` | `price_…` do Funcionário adicional (Parte 3) |

Depois: **Deployments → no deploy de cima → `⋯` → Redeploy** (a Vercel só
enxerga variável nova num deploy novo). Espere ficar **Ready**.

> Se usou o `.env.local` com a `sk_live_…` só pra rodar o script (Caminho B),
> pode voltar o `.env.local` pra `sk_test_…` depois — o `.env.local` é a sua
> máquina; quem vale pro site é a Vercel.

## Parte 7 — Testar de verdade (E2E)
1. Faça um **cadastro novo** (uma oficina de teste sua, pode apagar depois com o
   script da Fase 9) e, no passo **"Escolher plano"**, escolha um plano.
2. Deve abrir o **Checkout do Stripe em Live**. Pague com um **cartão real**.
3. Confira que:
   - a oficina volta **ativa** e o onboarding segue (= o webhook Live funcionou);
   - no Stripe (Live) aparece o pagamento e a **assinatura ativa**;
   - a **"oficina do zayia" continua entrando normal** (cortesia intacta).
4. Se quiser, **cancele a assinatura de teste** e **estorne (refund)** o
   pagamento no painel do Stripe pra não ficar com cobrança de verdade.

---

## Cupons (se for usar)
Cupons criados em teste **não** passam pro Live. Pra dar desconto (ex.: 1º mês),
recrie o cupom pelo admin do Kambio (tela **Planos**) **com a chave Live já no
ar** — o admin cria o cupom no modo da chave ativa (PLAN-6 Fase 7).

## Checklist rápido (marque antes de dizer "no ar")
- [ ] Conta Stripe **ativada** (recebe pagamento).
- [ ] 3 preços **Live** criados → 3 `price_…` novos.
- [ ] Webhook **Live** criado com os **6 eventos** → `whsec_…` novo.
- [ ] `sk_live_…` e `pk_live_…` em mãos.
- [ ] As **6 variáveis** atualizadas na Vercel (**Production**).
- [ ] **Redeploy** feito e **Ready**.
- [ ] Pagamento real de teste **ativou** a oficina; cortesia segue entrando.

Deu erro? Manda o print. "Pagamento indisponível" quase sempre é nome de
variável errado, variável sem o escopo **Production**, ou faltou **redeploy**.
