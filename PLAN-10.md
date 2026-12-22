# PLAN-10 / Marco 11 — Nota Fiscal: conector NATIVO (Bling) + integração aberta como Opção B

Dar ao dono da oficina um jeito **fácil** de ligar o Kambio ao sistema de nota
que ele usa: um botão **"Conectar com Bling"** (login + autorizar, sem criar app
nem copiar chave). O Kambio **continua sem emitir** — ele só repassa os dados da
OS pronta (**só venda, nunca custo/taxa/lucro**) e manda a Bling emitir; a Bling
devolve número/série/chave/PDF/XML, que o Kambio guarda e mostra na OS.

A **integração aberta da PLAN-9** (webhook + API REST + API key) **não sai** —
ela vira a **Opção B / fallback** pra oficina que não usa uma plataforma com
conector nativo (sistema próprio, do contador, software de nicho).

Guia técnico geral: **[CLAUDE.md](CLAUDE.md)**. Comportamento do produto:
**[PRD.md](PRD.md)**. Base desta feature: **[PLAN-9.md](PLAN-9.md)**. Disciplina
(como nos outros planos): **1 branch por fase**, vistoria (typecheck · lint ·
build · testes) e **aprovação do dono antes do commit/merge/push**.

---

## Por que assim (decisão estratégica)

A PLAN-9 resolveu o encanamento (Opção B, integração aberta), mas pôs o trabalho
de **ligar os canos** no colo de quem integra — e um **patrão leigo não cria app
nem copia credenciais**. As oficinas (mecânica, estética, autocenter, troca de
óleo, funilaria…) usam **ERPs de gestão que emitem nota** (Bling, ContaAzul,
Omie, Tiny), não os "motores" de API pura (Nuvem Fiscal, Focus, PlugNotas). Um
**conector nativo** com OAuth transforma a ligação em **1 clique**: o Kambio
registra **um app por plataforma** (nível Kambio, uma vez) e o dono só **autoriza**.

Começamos por **uma** plataforma — **Bling** (a mais popular e com OAuth). As
outras entram depois, uma por vez, encaixando no mesmo motor multi-provedor.

> **Pergunta aberta pra validar com as oficinas-piloto antes de cravar:** qual
> sistema de nota elas **já usam hoje**? O conector certo é o do sistema que elas
> já têm. Se a maioria não for Bling, trocar a 1ª plataforma é barato (o motor é
> o mesmo; muda só o "adaptador").

## O que muda em relação à PLAN-9

A arquitetura vira **multi-provedor**. A PLAN-9 vira a **base** e ganha um irmão:

```
                         ┌─ Provedor "bling"  (NOVO — OAuth, 1 clique)
BASE (reaproveitada) ────┤
 montarPayloadFiscal     └─ Provedor "aberto" (PLAN-9 — webhook/pull/API key)
 fiscal_config/eventos/segredos                 vira a Opção B / fallback
 card na OS + botão "Enviar para nota fiscal"
 regra "só OS entregue" + cancelamento
```

Reaproveitamento ~60–70%. **Nada da PLAN-9 é apagado.** O ponto de encaixe é o
`despacharEmissao` em [src/lib/fiscal/envio.ts](src/lib/fiscal/envio.ts): ele já
monta o pacote com `montarPayloadFiscal`; passa a **ramificar pelo provedor** —
`aberto` segue o `despachar` atual (HMAC/pull), `bling` chama o novo
`despacharBling`.

## Decisões aprovadas pelo dono (2026-12-21)
1. **Conector nativo Bling** como 1ª plataforma; **PLAN-9 vira Opção B** (não remove).
2. **Kambio segue ISENTO de emitir** — só repassa; a Bling emite e assume o fiscal (zero risco jurídico, zero custo por nota pro Kambio).
3. **OAuth por oficina**: credenciais do **app** são do Kambio (env, uma vez); cada oficina **autoriza a sua conta Bling**. O token fica **cifrado**, por empresa.
4. **Gatilho = o mesmo botão** "Enviar para nota fiscal" na OS entregue (os 3 perfis) — reuso total da PLAN-9.
5. **1ª nota = NF-e de produto (peça)** em **homologação**. NFS-e (serviço) e NFC-e (balcão) ficam pra fases seguintes.
6. **UI multi-provedor**: "Conectar com Bling" vira o padrão; a integração aberta (com a documentação técnica) recolhe atrás de **"Outro sistema / avançado"**.

## Princípios (do CLAUDE.md, valem aqui)
- **Multi-tenant**: o `empresa_id` vem da sessão / do OAuth da empresa, **nunca** do corpo. RLS ligada; segredos só service-role.
- **Dinheiro no servidor, em centavos**: o pacote é o mesmo `montarPayloadFiscal` (só venda). O adaptador da Bling **não recebe** custo/taxa/lucro.
- **Segredos só no servidor**: `BLING_CLIENT_SECRET` só em env de servidor; tokens OAuth **cifrados** em `fiscal_segredos` (tabela só service-role), nunca voltam pro navegador.
- **Permissão em duas camadas**: conectar/desconectar Bling é **só gestor** (patrão/gerente) — no servidor **e** na RLS. O funcionário **usa** (clica "Enviar"), não configura.

---

## Modelo de dados (migração `0051`)

Aditiva — não mexe no que a PLAN-9 criou, só acrescenta:

- **`fiscal_config.provedor`** — novo enum `fiscal_provedor` (`aberto` | `bling`),
  **default `aberto`** (toda oficina existente continua na Opção B). Decide o
  ramo do `despacharEmissao`.
- **`fiscal_segredos`** ganha as colunas do token Bling (todas **cifradas** /
  nulas quando não conectado): `bling_access_cifrado`, `bling_refresh_cifrado`,
  `bling_expira_em` (timestamptz), e o id da conta/loja Bling se preciso. Mesma
  tabela só service-role; mesmo padrão de cifra do `webhook_secret_cifrado`.
- Tipos TS em [src/types/supabase.ts](src/types/supabase.ts); enum novo nas
  constantes.

Sem tabela nova. O vínculo OS↔nota continua em `fiscal_eventos` (o adaptador da
Bling grava `numero_nota`/`serie`/`chave_acesso`/`link_pdf`/`link_xml` igual ao
callback da PLAN-9 faz hoje).

---

## OAuth da Bling (didático)

Fluxo "authorization code" (o mesmo do "Entrar com o Google"):

1. **Uma vez (Kambio):** registrar um **app** no portal de desenvolvedor da
   Bling → guardar `BLING_CLIENT_ID` e `BLING_CLIENT_SECRET` no env do servidor
   (Vercel). Redirect URI = `https://<kambio>/api/fiscal/bling/callback`.
2. **Por oficina (dono clica):** "Conectar com Bling" →
   `GET /api/fiscal/bling/conectar` redireciona pro **authorize** da Bling com um
   `state` assinado (amarra a volta à empresa logada, anti-CSRF).
3. O dono **autoriza** na tela da Bling → a Bling chama
   `GET /api/fiscal/bling/callback?code=…&state=…`.
4. O callback **troca o `code` por token** (access + refresh), **cifra e grava**
   em `fiscal_segredos`, seta `fiscal_config.provedor='bling'` + `ativo=true`, e
   volta pra Conta → Nota fiscal "Conectado ✓".
5. **Renovação:** o access token expira (~horas); um helper usa o **refresh
   token** pra renovar sob demanda, antes de cada emissão.
6. **Desconectar:** server action limpa os tokens e volta `provedor` pra `aberto`
   (ou desliga).

> Setup fiscal que **continua no colo da oficina** (o conector não tira): a Bling
> precisa ter o **certificado A1**, o **regime** e os **impostos dos produtos**
> configurados. Quem já usa Bling já tem isso. Pro **teste**, a oficina põe a
> Bling em **ambiente de Homologação** (nota sem valor fiscal).

---

## Mapeamento fiscal — NF-e de peça (a parte difícil)

Novo `src/lib/fiscal/bling/mapear.ts` (**puro, testável**): traduz o pacote do
`montarPayloadFiscal` → corpo da NF-e da Bling. É aqui que mora o risco; manter o
escopo **mínimo** e **confirmar contra as respostas reais da Bling** (não dá pra
abrir a doc deles neste ambiente):

- **Destinatário** = cliente da OS. ⚠️ **Lacuna real:** NF-e pede **CPF/CNPJ** do
  destinatário e a tabela `clientes` só tem nome/telefone. Opções a decidir na
  fase: (a) campo **CPF** opcional no cliente; (b) emitir como **consumidor não
  identificado** quando faltar; (c) deixar pra NFC-e. Pro **teste em homologação**
  dá pra usar um CPF de teste.
- **Itens** = `itens` do pacote (descrição, quantidade, preço de venda, código).
  NF-e exige **NCM/CFOP/CST-CSOSN** por item — normalmente **puxados do cadastro
  do produto na Bling** (por isso cadastrar o produto lá antes, ou casar pelo
  código). Serviço (`tipo='servico'`) **não** entra na NF-e de peça (fica pra NFS-e).
- **Emitente** = já vem da `fiscal_config` (CNPJ/IE/regime/endereço), ou a Bling
  usa o cadastro da própria conta.

`despacharBling` (novo, em `src/lib/fiscal/bling/`): renova token → (cria/acha
contato) → cria NF-e → envia → lê número/chave/links → grava `fiscal_eventos`
como `confirmado`. Erro da Bling → mensagem em pt-BR pro dono, evento `erro`.

---

## Fases

### Fase 1 — Fundação multi-provedor
- Migração **0051**: enum `fiscal_provedor` + `fiscal_config.provedor` (default `aberto`) + colunas de token Bling (cifradas) em `fiscal_segredos`. Tipos TS.
- `despacharEmissao` passa a **ler `provedor`** e ramificar (ainda só `aberto` funciona; `bling` devolve "em breve"). Nada quebra pra quem está na Opção B.
- Env `BLING_CLIENT_ID`/`BLING_CLIENT_SECRET` documentados no `.env.local.example`.
- Teste: provedor default `aberto`; a Opção B segue idêntica (os testes da PLAN-9 continuam verdes).

### Fase 2 — OAuth Bling (conectar / desconectar)
- `GET /api/fiscal/bling/conectar` (redirect pro authorize, `state` assinado, só gestor) e `GET /api/fiscal/bling/callback` (troca code→token, cifra, grava, `provedor='bling'`+`ativo`).
- Helper `tokenBlingValido(empresaId)` (renova via refresh quando perto de expirar) em `src/lib/fiscal/bling/oauth.ts`.
- Server action `desconectarBling` (limpa tokens, volta provedor).
- Testes: `state` amarra à empresa (isolamento — chave/retorno de uma empresa não vale pra outra); refresh renova; desconectar limpa.

### Fase 3 — Mapeamento + emissão NF-e (peça) em homologação
- `src/lib/fiscal/bling/mapear.ts` **puro** (pacote Kambio → corpo NF-e Bling) + testes que provam **sem custo/taxa/lucro** e separação produto/serviço.
- `despacharBling` (cria contato/NF-e, envia, lê retorno, grava `fiscal_eventos`). Branch `bling` do `despacharEmissao` ligado.
- Tratar a lacuna do **CPF do destinatário** conforme decidido (campo opcional ou consumidor não identificado).
- Cancelamento → evento pra Bling (reusa o gatilho da PLAN-9).

### Fase 4 — UI multi-provedor + card
- Conta → Nota fiscal vira **dois cards**: **"Conectar com Bling"** (estado conectado/desconectado, botão autorizar/desconectar) e **"Outro sistema (avançado)"** recolhendo a config aberta da PLAN-9 + a documentação da API.
- O **card na OS** e o botão **"Enviar para nota fiscal"** já servem (reuso total) — passam a mostrar a nota venha de qual provedor vier.
- Estados vazio/carregando/erro, 360px, pt-BR, escondido do funcionário o que é de gestor.

### Fase 5 — Fecho
- Testes: branch de provedor, isolamento do OAuth por empresa, mapeamento sem custo/lucro, refresh de token, cancelamento.
- Atualizar **CLAUDE.md** (§15: citar o conector nativo Bling + modelo multi-provedor; tirar "conector nativo Bling" do *Fora desta fase* da PLAN-9), **PRD.md** (seção 14: "Conectar com Bling" no fluxo do dono) e a **Política de Privacidade** (envio a **Bling**, provedor configurado pela oficina). Nota do Obsidian; fechar o PLAN-10.

---

## Fora do escopo (desta feature)
- **NFS-e (serviço)** e **NFC-e (balcão)** pela Bling — fases seguintes (começamos por NF-e de peça).
- **Outras plataformas** (ContaAzul, Omie, Tiny…) — uma por vez, depois, no mesmo motor.
- **Kambio emissor-as-a-service** (certificado, cobrança por nota) — segue fora.
- **Setup fiscal da oficina na Bling** (certificado A1, impostos por produto) — é da oficina; o conector não gerencia.
- Cancelamento automático de nota — o Kambio só **avisa** (regra da PLAN-9 mantida).

## Questões fiscais em aberto (decidir durante as fases)
- **CPF/CNPJ do destinatário** na NF-e (campo novo no cliente × consumidor não identificado × deixar pra NFC-e).
- **NCM/CFOP/CST** por item: puxar do produto cadastrado na Bling (casar por código) × preencher no Kambio.
- Confirmar os **endpoints e o corpo reais** da API v3 da Bling contra respostas de verdade (não foi possível abrir a doc neste ambiente; validar rodando o conector na máquina, que alcança a Bling).

## Migrações previstas
- **0051** — enum `fiscal_provedor` + `fiscal_config.provedor` (default `aberto`) + colunas de token Bling cifradas em `fiscal_segredos` (Fase 1).

---

## Status (2026-12-22) — Fases 1–5 ✅ na `main`

Fases 1–5 concluídas e mescladas. O que ficou pronto: fundação multi-provedor
(0051), OAuth da Bling (conectar/desconectar/refresh), mapeamento + emissão
NF-e de peça, UI multi-provedor (Conta → Nota fiscal) + campo CPF do cliente na
OS, testes (provedor, isolamento do OAuth, mapeamento sem custo/lucro, refresh)
e documentação (CLAUDE.md §15, PRD §14, Política de Privacidade). Vistoria da
última fase: typecheck · lint · 247 testes verdes.

**Pendente (passo do dono, não é código):** o **teste E2E real** — Bling em
**Homologação**, 1 produto com NCM cadastrado na Bling, cliente com CPF — pra
**confirmar os endpoints/corpo reais da API v3 da Bling** (hoje "a confirmar"
em `src/lib/fiscal/bling/constantes.ts`) e ajustar o `despacharBling`/`mapear`
contra a resposta de verdade. É o único ponto que não pôde ser validado neste
ambiente (sem acesso à `.com.br`). Próximas plataformas (ContaAzul/Omie/Tiny) e
NFS-e/NFC-e entram depois, no mesmo motor.
