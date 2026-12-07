# PLAN-5.md — Gerente, notificações na hora e acabamentos (Marco 6)

Quinta leva de trabalho do Kambio. Nasce do uso real do dono: o patrão nem sempre está na oficina e precisa de **alguém de confiança tomando conta** (gerente); as **notificações precisam chegar na hora** e com um texto que diga o carro, não "uma OS"; e vários **acabamentos** de telas que já existem (Fechamento, Conta, Onboarding) ficaram pela metade ou em inglês.

**Princípio que atravessa o plano:** nada aqui pode **vazar dinheiro pra quem não deve ver**. O item mais sensível é o **gerente** — um papel novo mexe no coração do multi-tenant (o que cada perfil enxerga), e por isso é a **última fase**, com os testes de isolamento reforçados. Todo o resto é aditivo e de baixo risco, entregando valor rápido primeiro.

Fonte da verdade do produto: **[PRD.md](PRD.md)**. Regras técnicas: **[CLAUDE.md](CLAUDE.md)**. A **Portaria de Vistoria** é a mesma dos planos anteriores (typecheck · lint · build · testes · segurança · 360px), com aprovação do dono **antes** do commit/merge. A numeração de migração continua de onde o PLAN-4 parou: **próxima é a 0027**.

---

## ⚠️ Decisões que mexem no CLAUDE.md — aprovadas, aplicadas dentro de cada fase

Como nos planos anteriores, o CLAUDE.md é atualizado **dentro da fase** que implementa cada mudança (evita o documento descrever algo que ainda não existe no código).

1. **Novo papel `gerente` (§4, §5, §10, §11).** Terceiro valor do enum `papel` (`patrao` | `funcionario` | `gerente`). O gerente vê **quase tudo** do patrão (lucro, custo, painel, fechamento, catálogo, estoque, histórico), mas **não** vê/mexe em assinatura e cobrança, **não** exclui a empresa, **não** cria/remove outros gerentes e **não** edita custos fixos/taxas (só visualiza). → **Fase 6**.
2. **Só o patrão gerencia gerentes (§11).** Patrão promove/rebaixa e convida gerente; o gerente gerencia apenas **funcionários**. → **Fase 6**.
3. **Gerente conta como assento pago (§7).** Para a assinatura, gerente é contado como funcionário (além dos 2 inclusos, custa R$ 29,90/mês). A conta de assentos passa a somar `funcionario` **+** `gerente`. → **Fase 6**.
4. **Lembretes de 1 em 1 minuto (§8).** O cron de lembretes passa de `*/5` para `* * * * *` (1 min). Push com **urgência alta** (entrega imediata, sem o celular segurar pra poupar bateria). → **Fase 2**.
5. **Textos das notificações (§8/§10).** Avisos de OS passam a mostrar **modelo + placa** (ex.: "Corsa ABC1D23"), e os de pagamento o **valor total**. → **Fase 2**.
6. **Segmento "Outro" no onboarding (§5b).** Nova opção com campo de texto obrigatório; nesse caso o catálogo-modelo **começa vazio** (monta do zero). Nova coluna `empresas.segmento_livre`. → **Fase 1**.
7. **Histórico de alterações migra pra o Pátio (§10).** O card "Histórico de alterações" sai da Conta do patrão e vira uma **janela própria no Pátio** (ícone de relógio), mais rica (quem, o quê, antes→depois, data/hora, placa+modelo), com dinheiro só pra patrão/gerente. → **Fase 5**.
8. **Card da Empresa editável (§10/§11).** Nome, cidade e segmento passam a ser editáveis — **só pelo patrão**. → **Fase 4**.

---

## Ordem de prioridade (racional)

1. **Barato, isolado e sem risco primeiro:** onboarding (segmento "Outro"), e-mails em pt-BR, config do Stripe de teste — **Fase 1**.
2. **A dor do dia a dia:** notificações na hora e com texto certo — **Fase 2**.
3. **Conferência do caixa:** acabamentos do Fechamento — **Fase 3**.
4. **Conta:** empresa editável + termos/privacidade de acordo com a lei — **Fase 4**.
5. **Fiscalização:** histórico de edições no Pátio (e tira o card da Conta) — **Fase 5**.
6. **O coração do multi-tenant (maior risco), por último e bem testado:** papel gerente — **Fase 6**.

---

# BLOCO 1 — Acabamentos de baixo risco

## Fase 1 — Onboarding "Outro" + e-mails pt-BR + Stripe de teste ✅
- **Branch**: `f5-01-ajustes-rapidos`
- **Itens**:
  - **Segmento "Outro"** na tela de cadastro da empresa: ao escolher, abre um campo de texto; o avanço **só libera com o texto preenchido** (mesmo padrão de bloqueio das outras validações). Grava em `empresas.segmento_livre`; `segmento = 'outro'`. Catálogo-modelo **vazio** nesse caso (a pessoa monta digitando — já é permitido).
  - **Assuntos de e-mail em português**: os templates em código já estão em pt-BR (convite, boas-vindas, cobrança). O que está em inglês ("Confirm your email address") é o **Subject do Supabase Auth**, configurado **no painel** (Authentication → Email Templates → Subject de Confirmação e de Recuperação de senha). → **passo manual do dono**, documentado no README dos templates; sem código.
  - **Stripe de teste**: o "Pagamento indisponível no momento" é **falta de configuração**, não bug (o código chama `obterStripe()` e não acha as chaves). → **passo manual do dono**: criar os 3 produtos no Stripe (modo teste) e cadastrar `STRIPE_SECRET_KEY` (`sk_test_…`), `STRIPE_PRICE_BASICO`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_FUNCIONARIO`, `STRIPE_WEBHOOK_SECRET`. Nesta fase: **guia passo a passo** + conferir que os nomes das variáveis batem com `src/lib/stripe/planos.ts`.
- **Técnica**: migração `0027_segmento_livre.sql` (coluna `empresas.segmento_livre text`); ampliar a união `Segmento` com `"outro"`; validação no form (React Hook Form + Zod) e no servidor (`criarEmpresa`).
- **Onde**: `supabase/migrations/0027_segmento_livre.sql`, `src/types/*` (tipo `Segmento`), `src/components/onboarding/onboarding-wizard.tsx`, `src/server/onboarding.ts`, `supabase/email-templates/README.md`, CLAUDE.md §5b.
- **Depende de**: nada.
- **Pronto quando**: escolher "Outro" abre o campo e bloqueia vazio; a empresa salva com o segmento livre; o guia do Stripe de teste e dos Subjects pt-BR está escrito; nenhum teste existente quebra.
- **Feito** (branch `f5-01-ajustes-rapidos`, migração **0027** aplicada em produção):
  - **Segmento "Outro"**: opção no onboarding + campo de texto que aparece ao escolher + bloqueio se vazio (regra única `src/lib/onboarding/segmento.ts`, reusada no cliente e no servidor). Grava em `empresas.segmento_livre` (`segmento = 'outro'`); catálogo-modelo **vazio** nesse caso. Envio à RPC **retrocompatível** (segmentos prontos mandam só os 3 parâmetros antigos — o cadastro comum não quebra sem a migração). Migração 0027: `alter type segmento add value 'outro'` + coluna `segmento_livre` + RPC `criar_empresa_onboarding` com `p_segmento_livre`.
  - **E-mails pt-BR**: só passo manual (Subjects no painel do Supabase) — já documentado em `supabase/email-templates/README.md`. Templates em código já eram pt-BR.
  - **Stripe de teste**: guia passo a passo em `docs/stripe-teste.md` (resolve "Pagamento indisponível"); nomes das variáveis conferem com `src/lib/stripe/planos.ts`. Configurado e testado pelo dono.
  - **Testes**: +4 (`segmento-outro`): `ehSegmentoOutro` e `segmentoLivreValido` (vazio/espaços/curto bloqueiam; 2+ passam). Vistoria: **116 testes**, typecheck/lint/build verdes.

---

# BLOCO 2 — Notificações

## Fase 2 — Notificações na hora + textos novos
- **Branch**: `f5-02-notificacoes-realtime`
- **Itens**:
  - **Urgência alta** no envio (`web-push` com `urgency: 'high'` + `TTL`): os avisos de **OS paga** e **mudança de status** (hoje já enviados na hora) deixam de ser segurados pelo celular e chegam na hora.
  - **Lembretes de 1 em 1 minuto**: `vercel.json` passa o cron de `*/5 * * * *` para `* * * * *`. Worst case cai de ~5-7 min para ~1 min. (Realtime no segundo exigiria agendador externo — **fora do MVP**, decisão registrada.)
  - **Textos novos** (todos aprovados):
    - OS paga: **`Corsa ABC1D23 — recebido R$ 350,00`** (modelo + placa + valor total).
    - Status: **`Corsa ABC1D23 agora está Pronto`**.
    - Venda de balcão (sem veículo): **`Venda no balcão — R$ X`**.
  - Para isso, as funções `notificarOsPaga`/`notificarStatus` passam a receber **modelo** (não só placa). `placaDaOS` vira `veiculoDaOS` (placa + modelo).
- **Técnica**: opções no `webpush.sendNotification` em `src/lib/push/servidor.ts`; novos textos em `src/server/notificacoes.ts`; join do modelo em `src/server/operacao.ts` e `src/app/api/voz/confirmar/route.ts`; cron em `vercel.json`.
- **Onde**: `src/lib/push/servidor.ts`, `src/server/notificacoes.ts`, `src/server/operacao.ts`, `src/app/api/voz/confirmar/route.ts`, `vercel.json`, CLAUDE.md §8/§10.
- **Depende de**: nada.
- **Pronto quando**: ao mudar status/receber uma OS, o push chega em segundos com "Modelo Placa …"; um lembrete de 2 min chega em ~1 min; os textos batem com os aprovados; nada quebra se o veículo não tem modelo.

---

# BLOCO 3 — Fechamento

## Fase 3 — Fechamento: "por quem registrou" com placa + alinhamento
- **Branch**: `f5-03-fechamento`
- **Itens**:
  - **Card "Por quem registrou"**: passa a listar **cada OS finalizada** com **placa + modelo**, **quem registrou** (funcionário **ou patrão**, nome correto — hoje vem em branco) e **valor**. Se a OS for alterada depois, o valor **acompanha** (já é recalculado no servidor).
  - **Tabela do Histórico (dinheiro/crédito/Pix/débito)**: corrigir o desalinhamento (números vazando o card). Layout que **nunca quebra** nem sai da linha em 360px (uso de `min-w-0`/`truncate`/`tabular-nums`, e empilhar quando faltar espaço).
- **Técnica**: ajustar a leitura do fechamento em `src/lib/dados/*` (garantir nome do autor via `membros.nome`; trazer placa+modelo por OS); ajustes de layout em `src/components/fechamento/painel-fechamento.tsx`.
- **Onde**: `src/lib/dados/*` (fechamento), `src/components/fechamento/painel-fechamento.tsx`.
- **Depende de**: nada.
- **Pronto quando**: o card mostra placa/modelo + nome de quem registrou (funcionário e patrão) + valor, e muda junto quando a OS muda; a tabela de formas de pagamento fica alinhada em qualquer largura.

---

# BLOCO 4 — Conta

## Fase 4 — Empresa editável + Termos/Privacidade atualizados
- **Branch**: `f5-04-conta-empresa-termos`
- **Itens**:
  - **Card da Empresa editável** (nome, cidade, segmento) — **só o patrão** edita; passa pela RLS (patrão) **e** checagem no servidor. Grava em `auditoria` pelo trigger.
  - **Termos de Uso e Política de Privacidade**: ler as páginas atuais (`/termos`, `/privacidade`) por completo e **reescrever** cobrindo o que a LGPD e um bom termo exigem: dados coletados; **processamento de voz/áudio por IA (Groq) e que o áudio é apagado** após processar; Stripe (pagamento); push; e-mails (Resend); tempo de guarda; direitos do titular (acesso/correção/exclusão/portabilidade); base legal; contato do controlador; cookies; alterações do termo. Linguagem simples, mas completa.
- **Técnica**: Server Action `atualizarEmpresa` (patrão) com Zod; formulário no card (React Hook Form); reescrita de conteúdo em `src/app/termos/page.tsx` e `src/app/privacidade/page.tsx`.
- **Onde**: `src/app/patrao/conta/page.tsx` (card editável), `src/server/*` (ação), `src/app/termos/page.tsx`, `src/app/privacidade/page.tsx`, CLAUDE.md §10/§11.
- **Depende de**: nada.
- **Pronto quando**: o patrão edita nome/cidade/segmento e a alteração entra na auditoria; o funcionário **não** consegue editar; termos e privacidade refletem todas as features atuais e os pontos da LGPD.

---

# BLOCO 5 — Fiscalização

## Fase 5 — Histórico de edições no Pátio (ícone de relógio) + tirar card da Conta ✅
- **Branch**: `f5-05-historico-patio`
- **Itens**:
  - **Janela "Histórico" no Pátio** (ícone de relógio): lista as **edições** de OS/orçamento a partir da tabela `auditoria`, bem organizada e com **cores** (ex.: verde = item adicionado, vermelho = removido). Cada linha mostra: **quem editou**, **o que entrou/saiu**, **data e hora**, **placa + modelo** do veículo.
  - **Extras aprovados**: **valor antes → depois** da OS; **filtro por funcionário e por dia** + busca por placa; marca quando a edição foi **depois do serviço iniciado**; badge "editado por funcionário". **Custo/lucro das linhas só aparecem pra patrão/gerente** — funcionário vê o histórico sem dinheiro.
  - **Remover o card "Histórico de alterações"** da Conta do patrão (a função passou pra cá).
- **Técnica**: leitura da `auditoria` com join do veículo (view/RPC de leitura se necessário — possível migração só de leitura/índice); componente de timeline no Pátio; respeitar views sem custo para o funcionário.
- **Onde**: `src/app/(patrao)/patio/*` e `src/app/(funcionario)/patio/*` (botão/janela), `src/lib/dados/*` (leitura de auditoria), `src/components/patio/*`, `src/app/patrao/conta/page.tsx` (remover card), possível `supabase/migrations/0028_auditoria_leitura.sql`, CLAUDE.md §10.
- **Depende de**: a infra de auditoria (triggers, migração 0004 — já existe).
- **Pronto quando**: o patrão/gerente abre o relógio no Pátio e vê todas as edições com cores, antes→depois e filtros; o funcionário vê o mesmo **sem dinheiro**; o card some da Conta; teste de "funcionário sem custo" cobre a nova tela.
- **Feito** (branch `f5-05-historico-patio`, migração **0029** — a numeração 0028 do plano foi usada pela Fase 4; a do gerente passa a **0030**):
  - **Janela "Histórico"** no Pátio (botão de **relógio**, os dois perfis): modal com timeline das edições de OS/orçamento (criada = verde, alterada = âmbar, excluída = vermelho), **antes→depois** de status e valor, autor + data/hora, badge "editado por funcionário" e aviso "após início do serviço". Filtros **no cliente**: quem editou, dia, busca por placa.
  - **Segurança (RPC `historico_os`, SECURITY DEFINER, 0029):** a `auditoria` tem RLS só-patrão e o JSONB carrega custo/taxa — a RPC escopa por empresa (`membros` + `auth.uid()`) e devolve **valor/custo só pro patrão** (`e_patrao`); funcionário recebe `null` (histórico "sem dinheiro"). Fase 6 troca por `e_gestor`.
  - **Card "Histórico de alterações" removido da Conta** (função migrou pro Pátio); `lerDadosConta` deixou de ler `auditoria`.
  - **Testes**: +1 (`historico-os`): patrão vê valor/custo, funcionário recebe `null`, outra empresa não enxerga a OS. **Passo manual do dono: aplicar a migração 0029** (sem ela a RPC não existe e o teste falha). typecheck · lint · build verdes.

---

# BLOCO 6 — Papel gerente (o coração, por último)

## Fase 6 — Gerente: papel, permissões, equipe editável e cobrança ✅
- **Branch**: `f5-06-gerente`
- **Itens**:
  - **Enum `papel` ganha `gerente`** (`alter type papel add value 'gerente'`). Novo helper SQL `e_gestor(empresa_id)` = patrão **ou** gerente (para as leituras com dinheiro). O gerente usa as **telas e tabelas do patrão** (não as views sem custo do funcionário).
  - **O que o gerente vê/faz**: Painel completo (faturamento, lucro, meta do mês), Pátio com custo/lucro, Estoque com custo + ajuste, Catálogo (custo e preço), Fechamento, Histórico (Fase 5), gerenciar **funcionários**, alertas.
  - **O que o gerente NÃO faz** (RLS **e** servidor): assinatura/cobrança (Stripe, trocar cartão, cancelar, ver valor do plano), excluir a empresa, criar/remover **outros gerentes**, editar **custos fixos/taxas** (só vê).
  - **Equipe mais editável**: botão **Editar** em cada membro → trocar entre **funcionário ↔ gerente** (só patrão troca para/de gerente), **ver e copiar o link do convite** de novo, **reenviar**. Convite já nasce com a opção **"adicionar como gerente"** (só patrão).
  - **Cobrança**: a contagem de assentos pagos passa a somar `funcionario` **+** `gerente` (2 inclusos no PRO; extras R$ 29,90). Ajusta `contarFuncionariosAtivos` e a sincronização do Stripe.
- **Técnica**: migração(ões) `0030`+`0031` (enum + `e_gestor` + policies das tabelas financeiras aceitando gerente, menos cobrança/exclusão/custos-fixos/taxas); roteamento das telas do gerente (reusa as do patrão, escondendo Assinatura/Conta-dono); servidor repete toda checagem; `src/server/assinatura.ts` conta gerente como assento; `src/server/equipe.ts` (papel no convite, troca de papel, link/reenvio).
- **Onde**: `supabase/migrations/0030_gerente_enum.sql` + `0031_gerente.sql` (+ ajustes de RLS/views), `src/lib/permissoes/*`, `src/server/equipe.ts`, `src/server/assinatura.ts`, `src/app/(patrao)/*` (acesso do gerente), `src/components/*` (Equipe editável), `src/types/supabase.ts`, CLAUDE.md §4/§5/§7/§10/§11.
- **Depende de**: ideal depois da Fase 5 (o gerente também usa o histórico).
- **Pronto quando**:
  - um **gerente** enxerga lucro/custo/painel/fechamento/catálogo/estoque e gerencia funcionários, mas **não** acessa assinatura, **não** exclui a empresa, **não** cria gerente e **não** edita custos fixos/taxas;
  - um **funcionário** continua **sem ver nada de dinheiro** (as views dele não mudaram);
  - duas empresas continuam **isoladas**;
  - a assinatura passa a cobrar o gerente como assento;
  - a Equipe permite trocar papel, copiar/reenviar o link do convite;
  - os testes de **isolamento** e **funcionário-sem-custo** foram **estendidos para o gerente** (gerente vê dinheiro da própria empresa e de nenhuma outra; não enxerga billing).
- **Feito** (branch `f5-06-gerente`, migrações **0030_gerente_enum.sql** + **0031_gerente.sql** — DUAS porque o Postgres não deixa USAR um valor novo de enum na mesma transação em que ele é criado; aplicar a 0030 primeiro, depois a 0031, cada uma no seu "Run"):
  - **Enum `papel` + helpers**: valor `gerente` (0030); `e_gestor` (patrão OU gerente, pras leituras com dinheiro) e `e_gerente` (só gerente, pra equipe) na 0031.
  - **RLS**: leituras financeiras (`catalogo_itens`, `ordens_servico`, `os_itens`, `movimentos_estoque`, `auditoria`, `uso_ia`, SELECT de `custos_fixos`/`taxas_pagamento`) passam a `e_gestor`; `ordens_servico` update/delete e `atualizar_os`/`historico_os` idem (gerente edita/vê qualquer OS; dia fechado segue só-patrão). `custos_fixos`/`taxas_pagamento` **escrita** continua só-patrão. Equipe: `membros_gerente_funcionario`/`convites_gerente_funcionario` deixam o gerente mexer **só** em `papel = 'funcionario'`.
  - **Telas**: gerente roteado pras telas do patrão (`rota-por-papel`, layouts; `funcionario/layout` e `comecar` desviam o gerente). Conta esconde Assinatura/dados e deixa Empresa só-leitura; Custos só-leitura; Equipe com selo de papel, convite com papel, "tornar gerente/funcionário" e "reenviar convite" (os dois últimos e o convite-gerente **só pro patrão**).
  - **Cobrança**: assento pago soma `funcionario` + `gerente` (`PAPEIS_PAGOS`); rebaixar pro Básico desativa os dois.
  - **Testes**: novo `tests/gerente.test.ts` (gerente vê dinheiro da própria empresa, não de outra; não edita custos/taxas; não exclui/renomeia empresa; gerencia funcionário mas não gerente/patrão nem promove; funcionário segue sem dinheiro). Vistoria: typecheck · lint · build verdes; **140 testes** passam (fora o do gerente). **Passo manual do dono: aplicar 0030 e depois 0031** (sem elas o enum não existe e o teste falha com `invalid input value for enum papel`).

---

## Mapa de fases

| Fase | Branch | Foco | Tipo |
| --- | --- | --- | --- |
| 1 ✅ | `f5-01-ajustes-rapidos` | Segmento "Outro" (migração 0027) + e-mails pt-BR (Supabase) + guia Stripe de teste | 🧱 acabamento |
| 2 | `f5-02-notificacoes-realtime` | Push urgência alta + cron lembretes 1 min + textos (modelo+placa+valor) | ✨ melhoria |
| 3 | `f5-03-fechamento` | "Por quem registrou" com placa/modelo/autor + alinhar tabela de pagamento | ✨ acabamento |
| 4 | `f5-04-conta-empresa-termos` | Empresa editável (só patrão) + Termos/Privacidade conforme LGPD | ✨ feature |
| 5 ✅ | `f5-05-historico-patio` | Histórico de edições no Pátio (relógio, cores, antes→depois, filtros, migração 0029) + tirar card da Conta | ✨ feature |
| 6 ✅ | `f5-06-gerente` | Papel gerente (enum + RLS + telas, migrações 0030+0031) + Equipe editável + link do convite + assento pago | 🧱 núcleo (maior risco) |

---

## Pendência registrada para o fim (herdada dos planos anteriores)

Quando **todas as fases** estiverem concluídas: **ligar a confirmação de e-mail** no Supabase (hoje desligada por decisão do dono). Os templates de HTML já foram traduzidos; falta só ligar o "Confirm email" e, na Fase 1, trocar os **Subjects** para pt-BR.

---

> Em dúvida sobre comportamento, o **PRD.md** vence no "o quê"; o **CLAUDE.md** detalha o "como". Este plano respeita os dois e só registra o que for novo.
