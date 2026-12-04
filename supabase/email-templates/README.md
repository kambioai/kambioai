# E-mails de autenticação (Supabase Auth)

Templates HTML dos e-mails que o **Supabase Auth** envia (via SMTP do Resend).
São diferentes dos e-mails do produto (boas-vindas, convite, cobrança), que saem
pelo nosso código em `src/lib/email/` com a API do Resend.

Só dois e-mails de Auth importam no Kambio:

| Arquivo | Slot no painel (Authentication → Emails → Templates) | Assunto sugerido |
| --- | --- | --- |
| `confirmacao-cadastro.html` | **Confirm signup** | `Confirme seu e-mail — Kambio` |
| `recuperar-senha.html` | **Reset password** | `Redefinir sua senha — Kambio` |

Os outros templates padrão do Supabase (**Invite user**, **Magic Link**,
**Change Email**, **Reauthentication**) **não são usados** pelo Kambio:

- **Funcionário** entra por `admin.createUser({ email_confirm: true })`
  (`src/app/api/convite/aceitar/route.ts`) — já nasce confirmado, não recebe
  e-mail de confirmação. O convite em si sai pelo nosso Resend, não pelo Supabase.
- Login é só **e-mail + senha** (sem magic link).
- Não há troca de e-mail nem reautenticação no app.

> Ou seja: ligar "Confirm email" afeta **só o cadastro do patrão** (`signUp`).

---

## Como aplicar (painel do Supabase)

1. **Authentication → Emails → Templates**
   - **Confirm signup**: cole o conteúdo de `confirmacao-cadastro.html` e ajuste o
     assunto para `Confirme seu e-mail — Kambio`.
   - **Reset password**: cole o conteúdo de `recuperar-senha.html` e ajuste o
     assunto para `Redefinir sua senha — Kambio`.
   - Os botões **não** usam `{{ .ConfirmationURL }}` — apontam direto pra nossa
     rota `/auth/confirm` com `{{ .TokenHash }}` (ver "O que o código já faz").
     **Sempre que editar um template, cole a versão deste repositório** (a padrão
     do Supabase volta pro `{{ .ConfirmationURL }}` e reintroduz o bug do login).

2. **Authentication → URL Configuration**
   - **Site URL** = `https://kambioai.com.br`. É pra onde o link de **confirmação
     de cadastro** volta (o `signUp` não passa `emailRedirectTo`). O e-mail já é
     confirmado no servidor do Supabase **antes** do redirect, então basta o
     usuário cair no login e entrar — a Site URL não precisa estar na lista abaixo.
   - **Redirect URLs** — só o **reset de senha** precisa estar aqui (é ele que
     volta pra uma página do app que troca o código por sessão):
     - `https://kambioai.com.br/redefinir-senha`
     - `http://localhost:3000/redefinir-senha` (para testar local)
   - As entradas `.../auth/callback` são **restos de um fluxo antigo** (essa rota
     não existe mais) — não quebram nada, mas podem ser removidas.

3. **Authentication → Emails → SMTP** (uma vez, se ainda não estiver)
   - Host `smtp.resend.com`, usuário `resend`, senha = API key `re_...`,
     Sender no domínio verificado (`@kambioai.com.br`), porta 465 ou 587.

4. **Ligar a confirmação** — por último, só quando tudo acima estiver testado:
   - **Authentication → Providers → Email → Confirm email = ON**.

---

## Caindo no spam? (entregabilidade)

Chegar na caixa de entrada é questão de **autenticação de domínio no DNS** — não
de código. Checklist:

1. **Sender no domínio verificado.** No SMTP do Supabase, o *Sender email* tem que
   ser `@kambioai.com.br` (domínio "Verified" no Resend), **nunca**
   `onboarding@resend.dev` (domínio compartilhado de teste → vai pra spam).
2. **SPF + DKIM.** O Resend entrega esses registros quando você verifica o domínio
   (Resend → Domains → `kambioai.com.br`). Confirme que todos estão **Verified**.
3. **DMARC** (o que mais costuma faltar). No DNS do domínio, crie um registro TXT:
   - Nome/Host: `_dmarc`
   - Valor: `v=DMARC1; p=none; rua=mailto:dmarc@kambioai.com.br`
   - `p=none` só monitora (não bloqueia) — já basta pra melhorar a reputação.
4. **Teste a nota.** Mande um e-mail de teste para o [mail-tester.com](https://www.mail-tester.com)
   (ele dá um endereço, você dispara o reset pra ele e vê a pontuação /10 e o que
   falta). Alvo: 8+.
5. **Aquecimento.** Domínio novo começa com reputação baixa; os primeiros envios
   podem cair em spam e melhorar com o tempo. Evite marcar como spam nos testes —
   marque "não é spam" / mova pra caixa de entrada.

---

## O que o código já faz

- **Rota `/auth/confirm`** (`src/app/auth/confirm/route.ts`): valida o `token_hash`
  do e-mail **no servidor** (`verifyOtp`) e grava a sessão nos cookies. Os botões
  dos dois e-mails apontam pra cá:
  - reset → `/auth/confirm?token_hash=…&type=recovery&next=/redefinir-senha`
  - cadastro → `/auth/confirm?token_hash=…&type=signup&next=/`
  Com a sessão nos cookies, a pessoa cai **já logada** na tela certa — o reset abre
  direto os campos de senha nova; o cadastro confirmado entra no `/comecar`.
- **Cadastro** (`formulario-criar-conta.tsx`): quando "Confirm email" está **ON**,
  o `signUp` volta **sem sessão** — o formulário mostra "Conta criada! Confirme
  pelo link que enviamos". Com **OFF**, loga direto e vai pro `/comecar`.

### Por que não usamos `{{ .ConfirmationURL }}` (o bug do "caiu no login")

O `{{ .ConfirmationURL }}` padrão depende do verificador **PKCE** guardado no
`localStorage` de quem **iniciou** a ação. Se o link é aberto em outro
navegador/aparelho, por um scanner de link do e-mail, ou depois de o token já ter
sido tocado, a troca falha e o Supabase cai na **Site URL** (`/`), que redireciona
pro **login** — foi exatamente o sintoma observado no reset de senha. O
`token_hash` validado no servidor (`verifyOtp`) **não depende de localStorage** e
funciona em qualquer navegador.

> **Teste local:** os botões usam `{{ .SiteURL }}` como origem, que é fixa no
> painel (`https://kambioai.com.br`). Para testar reset/confirmação no `localhost`,
> troque a Site URL temporariamente — ou teste direto em produção.
