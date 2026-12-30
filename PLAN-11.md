# PLAN-11 / Marco 12 — PDF completo da OS + nota de peça e nota de serviço num botão só

Duas entregas, nesta ordem:

- **Parte A — PDF.** O orçamento, a OS e o recibo ganham o que falta (número,
  dados da oficina e do cliente, serviços e peças separados, datas certas,
  garantia, assinatura), **mantendo o nosso visual limpo**. Não depende da Bling
  nem de certificado digital.
- **Parte B — Notas.** Um clique em "Enviar para nota fiscal" pede à Bling
  **duas notas**: **NFC-e** (peças) e **NFS-e** (mão de obra).

O Kambio **continua sem emitir**: quem emite é a Bling, na conta da oficina.

Guia técnico: **[CLAUDE.md](CLAUDE.md)**. Produto: **[PRD.md](PRD.md)**. Base:
**[PLAN-9.md](PLAN-9.md)** e **[PLAN-10.md](PLAN-10.md)**. Disciplina de sempre:
**1 branch por fase**, vistoria (typecheck · lint · build · testes) e **aprovação
do dono antes do commit/merge/push**.

---

## Decisões

**Aprovadas pelo dono (2026-12-30)**
1. **PDF primeiro**, notas depois.
2. **Visual atual mantido.** A OS de concessionária usada como referência serve
   só para lembrar quais dados importam, não como layout.
3. **Duas notas, um botão.** A emissão automática ao entregar fica para depois,
   como opção **desligada por padrão**.
4. **Garantia padrão da oficina**, uma só, configurada na Conta. Sem garantia por
   OS nesta etapa.
5. A numeração da OS é **por oficina**, começa em 1 e não reaproveita números.
   As OS antigas recebem número pela ordem de criação.
6. Item avulso sem tipo definido **não vai para nota nenhuma** até alguém dizer se
   é peça ou serviço.
7. **Sem tratamento de desconto**: as oficinas quase não dão. Se o total salvo for
   diferente da soma dos itens (ex.: o patrão falou outro valor), o PDF mostra o
   **total cobrado** com uma linha "Ajuste", e a **nota não é enviada** até alguém
   conferir a OS.

---

## Problemas de hoje que este plano corrige

| # | Problema | Onde |
| --- | --- | --- |
| 1 | **PDF e nota usam o preço ATUAL do catálogo**, não o cobrado. Se o preço subir depois da venda, o recibo antigo muda | `buscarIntentOrdem` descarta o preço salvo do item de catálogo e `processar` usa `cat.preco` |
| 2 | **O total combinado se perde.** Patrão fechou por R$ 350 com itens somando R$ 380: o PDF e a nota saem com R$ 380 | `buscarIntentOrdem` devolve `totalFaladoReais: null` |
| 3 | **Serviço some da nota sem aviso** quando a OS também tem peça | [mapear.ts](src/lib/fiscal/bling/mapear.ts) |
| 4 | **Item avulso vira sempre peça**, inclusive mão de obra | [envio.ts](src/lib/fiscal/envio.ts) e [api/pdf](src/app/api/pdf/route.ts) |
| 5 | **A data do PDF é a do dia em que foi gerado** | [api/pdf](src/app/api/pdf/route.ts) |
| 6 | Se a Bling cria a nota mas recusa o envio, o id dela não fica guardado de forma utilizável, e tentar de novo **cria outra** | [emitir.ts](src/lib/fiscal/bling/emitir.ts) |

Os problemas 1 e 2 são os mais sérios: afetam o valor de um documento entregue
ao cliente. Por isso abrem o plano.

---

## Princípios (valem em todas as fases)

- **Só valores de venda** no PDF e nas notas. Nunca custo, taxa ou lucro.
- **Documento de OS salva usa o que foi SALVO**, nunca um recálculo pelo catálogo.
- **Dinheiro em centavos**, calculado no servidor.
- **NFC-e + NFS-e = total cobrado na OS**, ao centavo. Se não fechar, não emite.
- **Multi-tenant**: `empresa_id` vem da sessão; toda tabela nova nasce com RLS.
- **Campo vazio não aparece** no PDF: nada de "CNPJ: —".

---

# Parte A — PDF

## O que cada documento mostra

| Bloco | Orçamento | OS | Recibo |
| --- | --- | --- | --- |
| Logo, nome, telefone, CNPJ e endereço da oficina | ✅ | ✅ | ✅ |
| Número | ✅ | ✅ | ✅ |
| Datas | emissão + **validade** | **entrada** | entrada + **entrega** |
| Cliente: nome, telefone, CPF/CNPJ | ✅ | ✅ | ✅ |
| Veículo: placa, modelo, ano, km | ✅ | ✅ | ✅ |
| O que o cliente relatou | ✅ | ✅ | — |
| **Serviços** e **Peças** em blocos separados: qtd, unitário, total | ✅ | ✅ | ✅ |
| Subtotais e total (linha "Ajuste" só se o total cobrado for diferente da soma) | ✅ | ✅ | ✅ |
| Forma de pagamento | — | se já paga | ✅ |
| Observações da oficina | ✅ | ✅ | ✅ |
| Garantia | — | ✅ | ✅ |
| Números das notas fiscais (Parte B) | — | — | se houver |
| Assinatura | "Autorizo o serviço" | "Autorizo o serviço" | "Retirei o veículo" |

- **Recibo** abre com: "Recebemos de **Fulano** a quantia de **R$ X**".
- **Venda de balcão** não tem veículo: a assinatura vira "Recebi os produtos".
- **Rodapé:** "Este documento não é nota fiscal."
- **PDF gerado pela voz, antes de salvar**, ainda não tem número: sai sem ele.

**Fora de propósito** (coisa de concessionária): chassi, motor, seguradora,
franquia, prisma, combustível, tempo de mão de obra.

## Fase 1 — Valor e tipo certos (a base de tudo)
- **Migração 0052:** `os_itens.tipo` (`produto` | `servico`, aceita nulo). Itens
  antigos de catálogo herdam o tipo do catálogo. Avulsos antigos ficam **nulos**
  ("a definir"), sem chute. `registrar_os`, `atualizar_os` e a view
  `vw_os_itens_funcionario` passam a tratar o campo, sempre a partir da **última
  versão** de cada uma.
- **Leitor único** `lerOSParaDocumento(osId)`: usa preço, tipo e total **salvos**.
  PDF e nota passam a usá-lo. O editor da OS continua como está.
- O funcionário lê a OS sem dinheiro pelas views. O leitor confere no servidor que
  ele é membro da empresa e devolve só valores de venda, como o PDF já faz hoje.
- **Avulso ganha tipo:** a IA passa a devolver `tipo` em `itens_fora_do_catalogo`
  e o cartão mostra **Peça / Serviço** para corrigir. No PDF, "a definir" aparece
  em Peças, como hoje.
- **Testes:** mudar o preço no catálogo não altera o PDF de uma OS antiga; total
  cobrado preservado mesmo quando difere da soma; funcionário não recebe custo, taxa nem lucro.

## Fase 2 — Número, datas e dados da oficina
- **Migração 0053:**
  - `ordens_servico.numero`, único por empresa, dado por trigger com contador
    próprio (`os_contadores`), seguro para duas OS criadas ao mesmo tempo.
    Preenche as antigas por data de criação, **sem disparar auditoria nem a trava
    de dia fechado**.
  - `ordens_servico.entregue_em`, gravado por trigger ao virar `entregue` e limpo
    se a OS voltar de status. Nas antigas fica nulo e o PDF omite a data: não
    inventamos.
  - `empresas.telefone`, `empresas.garantia_dias`, `empresas.garantia_texto` e
    `empresas.orcamento_validade_dias`.
  - `vw_ordens_funcionario` ganha `numero` e `entregue_em` no fim da lista.
- **Conta → Empresa:** telefone, CNPJ, endereço, garantia e validade do orçamento.
  CNPJ e endereço **já existem** em `fiscal_config`: a tela grava lá, **sem ligar
  a integração fiscal** nem duplicar o dado. Continua **só do patrão**.
- O número aparece no Pátio e no detalhe da OS.
- **Testes:** números independentes entre duas empresas; criação simultânea sem
  repetir; funcionário e gerente não editam os dados da empresa.

> **Garantia:** sugerir 90 dias, prazo que o Código de Defesa do Consumidor dá
> para reclamar de defeito aparente em serviços e bens duráveis. A tela avisa que
> a garantia da oficina **não reduz** esse direito.

## Fase 3 — O novo PDF
- `montarComprovante` e o desenho em [src/lib/pdf/](src/lib/pdf/) conforme a
  tabela acima. Mesmas cores, fontes e logo.
- OS longa quebra de página sem cortar linha, e a assinatura não fica sozinha.
- Nome do arquivo com o número: `os-0042.pdf`.
- **Testes:** os três tipos; OS só de peça, só de serviço e mista; campos vazios;
  balcão; 40 itens; nenhum custo no resultado.
- **Aprovação visual do dono** com um PDF de cada tipo antes do merge.

## Fase 4 — Relato do cliente e observações
- **Migração 0056:** `ordens_servico.relato` e `ordens_servico.observacoes`.
- Dois campos **opcionais** no detalhe da OS, para os três perfis, com as mesmas
  regras de edição já existentes (funcionário só nos próprios, dia fechado
  bloqueado).
- Digitados. Preencher por voz fica para depois.

**➡ Fim da Parte A: vai ao ar sozinha.**

---

# Parte B — Duas notas num botão

## O que já sabemos

- **Peça e mão de obra em notas separadas** é o entendimento mais comum nas fontes
  consultadas ([fórum contábil](https://www.contabeis.com.br/forum/tributos-estaduais-municipais/192045/emissao-de-notas-fiscais-de-servico-e-pecas-em-manutencao-de/),
  [sistema para oficinas](https://actana.com.br/emissao-de-nota-fiscal-para-oficina-mecanica)).
  Não achamos regra oficial direta: **o contador confirma**.
- **Emissor Nacional:** segundo a Bling, ME e EPP do **Simples Nacional** emitem a
  NFS-e por ele **desde 01/11/2026** (Resolução CGSN nº 191/2026), e **a Bling
  atende esse caminho** ([configuração](https://ajuda.bling.com.br/hc/pt-br/articles/44527953382807-Configura%C3%A7%C3%A3o-da-NFS-e-no-Ambiente-Nacional-para-empresas-do-Simples-Nacional)).
- **Na Bling a oficina configura:** certificado A1, código de tributação nacional,
  código municipal e alíquota de ISS. O município precisa estar integrado ao
  ambiente nacional ([guia](https://ajuda.bling.com.br/hc/pt-br/articles/16774960762135-Como-configurar-a-emiss%C3%A3o-de-NFS-e-no-Ambiente-Nacional-no-Bling)).
- **IBS e CBS** na NFS-e do Simples passam a ser exigidos em **01/03/2027**
  ([Bling](https://ajuda.bling.com.br/hc/pt-br/articles/35705070501271-Simples-Nacional-na-Reforma-Tribut%C3%A1ria-o-que-muda-em-2027-e-como-configurar-o-Bling)).
  Essa data está perto e pode mudar o corpo da nota.

> Esses pontos vieram de **resumos de busca**. As páginas da Bling não abriram
> neste ambiente e precisam ser conferidas na Fase 5.

## O que ainda NÃO sabemos
- O formato da API de NFS-e da Bling: endpoints, campos obrigatórios, situações e
  permissões. A página de referência só abre num navegador.
- Se a NFS-e vai exigir **CPF e endereço** do cliente.
- Se a **NFC-e** funciona de ponta a ponta. Ela **nunca foi emitida** com
  certificado.

## Fase 5 — Porta de entrada (sem código)
Nada da Fase 7 começa sem isto respondido:

| Checagem | Quem |
| --- | --- |
| Abrir [developer.bling.com.br/referencia](https://developer.bling.com.br/referencia) no navegador e copiar as seções de **Notas Fiscais de Serviço** e **NFC-e** | Dono, com passo a passo |
| Ver se o app Kambio na Bling precisa de **permissão nova**. Se sim, quem já conectou terá de autorizar de novo | Dono |
| Achar uma **oficina parceira** com Bling, certificado A1 e NFS-e já configurada | Dono |
| Definir a **cidade** e o **regime** dessa oficina (São José do Rio Preto é a hipótese atual) | Dono |
| Validar com **contador**: duas notas, código do serviço e ISS | Dono + contador |
| Confirmar se dá para testar NFS-e em **homologação** | Bling |

**Se a API da Bling não servir**, paramos aqui e escolhemos outro caminho. A
Parte A e a Fase 6 continuam valendo.

## Fase 6 — Preparar para duas notas (já melhora a NFC-e)
- **Migração 0057**, em `fiscal_eventos`:
  - `modelo` (`nfce` | `nfse`, nulo na integração aberta). Eventos antigos da
    Bling: `nfce`, exceto se algum for da época da NF-e (conferir antes);
  - `id_externo`, o id da nota na Bling;
  - índice único parcial: no máximo **uma emissão ativa por OS e modelo**.
- **Reserva antes de chamar a Bling:** o evento é gravado como `pendente` primeiro.
  Dois cliques simultâneos não geram duas notas.
- **Retomada:** com `id_externo` salvo, tentar de novo **continua a mesma nota**.
  Em resposta incerta (tempo esgotado), consulta antes de criar outra.
- **Aviso honesto já nesta fase:** "Esta nota inclui só as peças (R$ 150,00). A mão
  de obra (R$ 200,00) não entra."
- **Total diferente da soma dos itens** bloqueia o envio: "O total desta OS
  (R$ 350,00) é diferente da soma dos itens (R$ 380,00). Confira antes de enviar."
- **Avulso "a definir"** bloqueia o envio e pergunta: peça ou serviço?
- A **integração aberta (PLAN-9) não muda**, só recebe preço e tipo corrigidos.
- **Testes:** clique duplo, retomada, trava por modelo, soma das notas = total.

## Fase 7 — Emitir a NFS-e
- `mapearNfseBling`, puro e testável: só itens `servico`, em reais, com placa e
  número da OS na descrição.
- `despacharBling` passa a comandar as notas necessárias:

| OS | Notas |
| --- | --- |
| Só peças | NFC-e |
| Só serviços | NFS-e |
| Peças + serviços | NFC-e **e** NFS-e |

- **Independentes:** se uma falha, a outra segue valendo.
- **Código do serviço e ISS** vêm da configuração da oficina na Bling. Só criamos
  esses campos no Kambio se a API exigir.
- **Endereço do cliente:** só se a Fase 5 mostrar que é obrigatório (migração
  própria, preenchimento por CEP).
- **Resposta demorada:** se a prefeitura não responder na hora, a nota fica "em
  processamento" e o Kambio consulta a Bling ao abrir a OS ou no botão "Atualizar".

## Fase 8 — Cartão da OS com as duas notas
- Uma linha por nota: **Peças (NFC-e)** e **Serviços (NFS-e)**, cada uma com valor,
  situação, número, PDF e XML.
- **"Tentar de novo" só na que falhou**, com o motivo em português simples.
- Antes de enviar, o resumo: "Vamos pedir 2 notas: peças R$ 150,00 e serviços
  R$ 200,00".
- **OS editada depois da nota:** avisa que a nota não muda junto.
- **OS cancelada:** lista **quais** notas cancelar na Bling. O Kambio só avisa.
- O **recibo** passa a mostrar os números das notas.

## Fase 9 — Teste real e fecho
- Em **homologação**, com a oficina parceira: só peças, só serviços, mista,
  com e sem CPF, uma falha proposital e um clique duplo.
- Só depois, **uma nota real** de valor baixo, acompanhada pelo contador.
- Atualizar CLAUDE.md, PRD.md, Política de Privacidade (novos dados enviados à
  Bling) e as notas do Obsidian.

> **Até esta fase passar, não prometer "emite nota fiscal" na venda.**

---

## Ordem e dependências

```
PARTE A  1 → 2 → 3 → 4  → no ar
PARTE B  6 (depende da 1)
         5 (pode começar já, em paralelo) ─┐
         6 ────────────────────────────────┴→ 7 → 8 → 9
```

**Vale começar a Fase 5 agora**: ela depende de outras pessoas (contador, oficina
parceira) e é o que mais pode atrasar.

## Migrações previstas
- **0052** — `os_itens.tipo` + RPCs e view (Fase 1)
- **0053** — número, entrega e dados da oficina (Fase 2)
- **0054** — segurança: plano, assinatura e isenção só pelo servidor (fora do plano)
- **0055** — segurança: equipe só pelo servidor (fora do plano)
- **0056** — relato e observações (Fase 4)
- **0057** — duas notas por OS (Fase 6)
- Endereço do cliente — só se a Fase 5 exigir

## Riscos

| Risco | Como tratamos |
| --- | --- |
| Falta de certificado digital impede o teste | Oficina parceira (Fase 5); Parte A não depende disso |
| API da Bling diferente do esperado | Fase 5 antes de qualquer código de NFS-e |
| Nota duplicada | Reserva + índice único + retomada (Fase 6) |
| Regra diferente em cada cidade | Começar por uma cidade; as demais, uma a uma |
| Mudança de 01/03/2027 (IBS/CBS) | Conferir com o contador na Fase 5 |
| Mexer em `registrar_os` e `atualizar_os`, que são o coração do app | Fase 1 isolada, com os testes de estoque, lucro e permissões verdes |

## Fora do escopo
- Desconto na OS e divisão dele entre as notas.
- Emissão automática ao entregar (próximo passo, depois da Fase 9).
- Cancelar nota pelo Kambio.
- NF-e (modelo 55) para empresa ou frota.
- Outras plataformas (ContaAzul, Omie, Tiny).
- Assinatura digital no celular: por enquanto, a linha para assinar no papel.
- Garantia diferente por OS ou por item.

---

## Status (2026-12-30)
Decisões 1 a 7 confirmadas com o dono.

**Fase 1: concluída** (branch `f11-01-valor-e-tipo`). Migração **0052** aplicada pelo dono
em 2026-12-30, `tests/documento-os-integracao.test.ts` passando e tela testada e aprovada
pelo dono.

**Fase 2: concluída** (branch `f11-02-numero-datas-oficina`). Migração **0053** aplicada pelo
dono em 2026-12-30, `tests/numero-os.test.ts` passando e aprovada pelo dono. Junto foi a
**0054** (segurança), também aplicada.

**Fase 3: concluída** (branch `f11-03-pdf-novo`), sem migração e aprovada pelo dono. OS já
entregue sai com "Retirei o veículo" no lugar de "Autorizo o serviço". **Próxima: Fase 4**
(relato e observações, migração **0056**).

**Fase 4: concluída** (branch `f11-04-relato-observacoes`). Migração **0056** aplicada pelo
dono em 2026-12-30 e aprovada por ele. Junto foi corrigida uma falha anterior: emoji, "→" ou
quebra de linha em qualquer campo derrubava o PDF. Todo texto agora passa por
`src/lib/pdf/texto.ts`. **Fim da Parte A. Próxima: Fase 5** (contador + oficina parceira com
Bling e certificado, sem código).

Além do previsto, a 0052 corrige o trigger `forcar_preco_catalogo`: ele ignorava a
peça por carro/ano, tratava o gerente como funcionário e regravava o preço antigo em
updates do servidor.

**Fase 6: adiantada em parte** (branch `f11-06a-nfce-campos`, sem migração). A NFC-e passou a
mandar pagamento, unidade, tipo do item, data com hora e contribuinte, conforme a especificação
oficial da Bling. Tentar de novo continua a mesma nota (id em `payload.bling.notaId`), e
"emitida" só aparece com a SEFAZ autorizando. **Falta:** a migração 0057 (modelo, `id_externo`,
índice único), a reserva contra clique duplo e os avisos da Fase 6. **Emissão ainda não provada:**
depende de certificado A1, Inscrição Estadual e credenciamento.
