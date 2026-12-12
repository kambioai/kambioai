"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Check, Plus, Trash2, UserPlus } from "lucide-react";

import { BaixarAppOnboarding } from "@/components/pwa/baixar-app-onboarding";
import { Button } from "@/components/ui/button";
import { ValorReais } from "@/components/valor-reais/valor-reais";
import { custosFixosPadrao } from "@/lib/onboarding/modelos-catalogo";
import { segmentoLivreValido } from "@/lib/onboarding/segmento";
import { rotuloSegmento } from "@/lib/rotulos";
import { criarEmpresa, salvarConfiguracaoInicial } from "@/server/onboarding";
import { atualizarParaPro, criarAssinatura } from "@/server/assinatura";
import { criarConvite } from "@/server/equipe";
import { PRECOS, type Plano } from "@/lib/stripe/planos";
import type { Segmento } from "@/types";

interface FuncionarioEditavel {
  chave: string;
  nome: string;
  email: string;
}

interface ItemEditavel {
  chave: string;
  nome: string;
  tipo: "produto" | "servico";
  custoCentavos: number;
  precoCentavos: number;
  estoque: number;
  estoqueMinimo: number;
  descricao: string;
}

interface CustoEditavel {
  chave: string;
  nome: string;
  valorCentavos: number;
}

const PASSOS = [
  "Sua empresa",
  "Escolher plano",
  "Catálogo",
  "Estoque",
  "Custos e taxas",
  "Convidar equipe",
  "Primeira venda",
  "Baixar o app",
] as const;

const SEGMENTOS = Object.keys(rotuloSegmento) as Segmento[];
const MAX_PARCELAS = 12;
const INCLUSOS_PRO = 2; // funcionários inclusos no PRO

let contador = 0;
const novaChave = () => `k${contador++}`;

export function OnboardingWizard({
  inicio,
  plano,
}: {
  inicio: number;
  plano: Plano;
}) {
  const [passo, setPasso] = useState(inicio);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Validação do passo "Custos e taxas": só marca os campos em vermelho depois
  // que o patrão TENTA avançar com algum custo incompleto.
  const [tentouCustos, setTentouCustos] = useState(false);
  const refsCustos = useRef<Map<string, HTMLLIElement>>(new Map());

  // Passo 0 — empresa
  const [nome, setNome] = useState("");
  const [cidade, setCidade] = useState("");
  const [segmento, setSegmento] = useState<Segmento>("oficina_moto");
  // Só aparece/vale quando o segmento é "outro" (o patrão digita o próprio).
  const [segmentoLivre, setSegmentoLivre] = useState("");

  // Passo 1/2 — catálogo e estoque
  const [itens, setItens] = useState<ItemEditavel[]>([]);

  // Passo 3 — custos e taxas
  const [custos, setCustos] = useState<CustoEditavel[]>(
    custosFixosPadrao.map((c) => ({ ...c, chave: novaChave() })),
  );
  const [taxaDebito, setTaxaDebito] = useState(2);
  const [taxasCredito, setTaxasCredito] = useState<number[]>(() => {
    const arr = Array<number>(MAX_PARCELAS).fill(0);
    arr[0] = 3.5;
    return arr;
  });

  // Passo 5 — equipe. `planoLocal` pode virar "pro" se o patrão fizer upgrade.
  const [planoLocal, setPlanoLocal] = useState<Plano>(plano);
  const [funcionarios, setFuncionarios] = useState<FuncionarioEditavel[]>([]);
  const [equipeMsg, setEquipeMsg] = useState<string | null>(null);

  // Passo 7 — baixar o app (obrigatório). Só libera o "Salvar" quando instalado.
  const [appPronto, setAppPronto] = useState(false);

  const total = PASSOS.length;
  const progresso = Math.round(((passo + 1) / total) * 100);

  function voltar() {
    setErro(null);
    setTentouCustos(false);
    // Não volta antes do passo em que o onboarding retomou (empresa/plano já
    // feitos não dá pra desfazer).
    setPasso((p) => Math.max(p - 1, inicio));
  }

  // Um custo só vale se tiver nome E valor. Campo em branco = inválido.
  const custoInvalido = (c: CustoEditavel) =>
    c.nome.trim() === "" || c.valorCentavos <= 0;
  const custosTemInvalido = custos.length === 0 || custos.some(custoInvalido);

  function avancarCustos() {
    if (custosTemInvalido) {
      setTentouCustos(true);
      const primeiro = custos.find(custoInvalido);
      if (primeiro) {
        requestAnimationFrame(() =>
          refsCustos.current.get(primeiro.chave)?.scrollIntoView({
            behavior: "smooth",
            block: "center",
          }),
        );
      }
      return;
    }
    setTentouCustos(false);
    setPasso(5); // vai para o passo de equipe
  }

  async function concluirEmpresa() {
    setErro(null);
    // "Outro" só avança com o segmento digitado (mesmo bloqueio das demais
    // validações obrigatórias do onboarding).
    if (segmento === "outro" && !segmentoLivreValido(segmentoLivre)) {
      setErro("Digite o segmento da sua oficina para continuar.");
      return;
    }
    setOcupado(true);
    const r = await criarEmpresa({
      nome,
      cidade,
      segmento,
      segmentoLivre: segmento === "outro" ? segmentoLivre.trim() : undefined,
    });
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    // M1.1: sem catálogo pré-pronto — o patrão cadastra só o que usa.
    setPasso(1);
  }

  async function concluir() {
    setErro(null);
    setOcupado(true);
    const taxas = [
      { forma: "debito" as const, parcelas: 1, percentual: taxaDebito },
      ...taxasCredito.map((p, i) => ({
        forma: "credito" as const,
        parcelas: i + 1,
        percentual: p,
      })),
    ];
    const r = await salvarConfiguracaoInicial({
      itens: itens
        .filter((i) => i.nome.trim() !== "")
        .map((i) => ({
          nome: i.nome.trim(),
          tipo: i.tipo,
          custoCentavos: i.tipo === "servico" ? 0 : i.custoCentavos,
          precoCentavos: i.precoCentavos,
          estoque: i.estoque,
          estoqueMinimo: i.estoqueMinimo,
          descricao:
            i.tipo === "servico" ? i.descricao.trim() || null : null,
        })),
      custos: custos
        .filter((c) => c.nome.trim() !== "")
        .map((c) => ({ nome: c.nome.trim(), valorCentavos: c.valorCentavos })),
      taxas,
    });
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    window.location.assign("/patrao/painel");
  }

  // ----- edição de itens -----
  type CampoNumerico =
    | "custoCentavos"
    | "precoCentavos"
    | "estoque"
    | "estoqueMinimo";
  function atualizarItem(chave: string, campo: CampoNumerico, valor: number) {
    setItens((l) => l.map((i) => (i.chave === chave ? { ...i, [campo]: valor } : i)));
  }
  function atualizarNome(chave: string, nome: string) {
    setItens((l) => l.map((i) => (i.chave === chave ? { ...i, nome } : i)));
  }
  function atualizarDescricao(chave: string, descricao: string) {
    setItens((l) =>
      l.map((i) => (i.chave === chave ? { ...i, descricao } : i)),
    );
  }
  function atualizarTipo(chave: string, tipo: "produto" | "servico") {
    setItens((l) =>
      l.map((i) =>
        i.chave === chave
          ? { ...i, tipo, custoCentavos: tipo === "servico" ? 0 : i.custoCentavos }
          : i,
      ),
    );
  }
  function apagarItem(chave: string) {
    setItens((l) => l.filter((i) => i.chave !== chave));
  }
  function adicionarItem() {
    setItens((l) => [
      {
        chave: novaChave(),
        nome: "",
        tipo: "produto",
        custoCentavos: 0,
        precoCentavos: 0,
        estoque: 0,
        estoqueMinimo: 0,
        descricao: "",
      },
      ...l,
    ]);
  }

  function avancarCatalogo() {
    if (itens.filter((i) => i.nome.trim() !== "").length === 0) {
      setErro("Adicione pelo menos um item ao catálogo para continuar.");
      return;
    }
    setErro(null);
    setPasso(3); // vai para o estoque
  }

  // ----- passo 1: escolher plano (assina de verdade no Stripe) -----
  async function assinarPlano(p: Plano) {
    setErro(null);
    setOcupado(true);
    try {
      const r = await criarAssinatura({ plano: p, retorno: "/comecar" });
      if (!r.ok) {
        setOcupado(false);
        setErro(r.erro);
        return;
      }
      // Vai pro Checkout do Stripe; volta pra /comecar já ativo. Não reseta
      // `ocupado` no sucesso — a página já está navegando pra fora.
      window.location.assign(r.url);
    } catch {
      // Se a ação de servidor estourar, não deixa o botão preso em "Abrindo...".
      setOcupado(false);
      setErro("Não consegui abrir o pagamento. Tente de novo.");
    }
  }

  // ----- passo 5: equipe -----
  async function fazerUpgradePro() {
    setErro(null);
    setOcupado(true);
    const r = await atualizarParaPro();
    setOcupado(false);
    if (!r.ok) {
      setErro(r.erro);
      return;
    }
    setPlanoLocal("pro");
  }

  function adicionarFuncionario() {
    setFuncionarios((l) => [
      ...l,
      { chave: novaChave(), nome: "", email: "" },
    ]);
  }
  function atualizarFuncionario(
    chave: string,
    campo: "nome" | "email",
    valor: string,
  ) {
    setFuncionarios((l) =>
      l.map((f) => (f.chave === chave ? { ...f, [campo]: valor } : f)),
    );
  }
  function removerFuncionario(chave: string) {
    setFuncionarios((l) => l.filter((f) => f.chave !== chave));
  }

  const funcsPreenchidos = funcionarios.filter((f) => f.nome.trim() !== "");
  const extras = Math.max(0, funcsPreenchidos.length - INCLUSOS_PRO);

  async function concluirEquipe() {
    setErro(null);
    setOcupado(true);
    let enviados = 0;
    for (const f of funcsPreenchidos) {
      const r = await criarConvite({ nome: f.nome.trim(), email: f.email.trim() });
      if (r.ok) enviados += 1;
    }
    setOcupado(false);
    if (funcsPreenchidos.length > 0 && enviados === 0) {
      setErro("Não consegui enviar os convites. Tente de novo.");
      return;
    }
    setEquipeMsg(
      enviados > 0
        ? `${enviados} convite(s) enviado(s). Quando aceitarem, entram na sua equipe.`
        : null,
    );
    setPasso(6); // vai para a primeira venda
  }

  const produtos = itens.filter((i) => i.tipo === "produto");

  return (
    <div className="space-y-6">
      {/* Progresso */}
      <div>
        <div className="flex items-center justify-between text-legenda text-texto-secundario">
          <span>
            Passo {passo + 1} de {total}
          </span>
          <span>{progresso}%</span>
        </div>
        <div
          className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-linha"
          role="progressbar"
          aria-valuenow={progresso}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso do cadastro"
        >
          <div
            className="h-full rounded-full bg-destaque transition-all"
            style={{ width: `${progresso}%` }}
          />
        </div>
        <h2 className="mt-4 font-grotesk text-titulo font-bold text-principal">
          {PASSOS[passo]}
        </h2>
      </div>

      {erro ? (
        <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
          {erro}
        </p>
      ) : null}

      {/* Passo 0 — empresa */}
      {passo === 0 ? (
        <div className="space-y-4">
          <Campo label="Nome da oficina">
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Oficina do Zé Motos"
              className={entradaClasse}
            />
          </Campo>
          <Campo label="Cidade">
            <input
              value={cidade}
              onChange={(e) => setCidade(e.target.value)}
              placeholder="Ex.: Goiânia"
              className={entradaClasse}
            />
          </Campo>
          <Campo label="Segmento">
            <select
              value={segmento}
              onChange={(e) => setSegmento(e.target.value as Segmento)}
              className={entradaClasse}
            >
              {SEGMENTOS.map((sg) => (
                <option key={sg} value={sg}>
                  {rotuloSegmento[sg]}
                </option>
              ))}
            </select>
          </Campo>
          {segmento === "outro" ? (
            <Campo label="Qual o segmento da sua oficina?">
              <input
                value={segmentoLivre}
                onChange={(e) => setSegmentoLivre(e.target.value)}
                placeholder="Ex.: Retífica de motores"
                maxLength={60}
                aria-label="Segmento da oficina"
                className={entradaClasse}
              />
            </Campo>
          ) : null}
        </div>
      ) : null}

      {/* Passo 1 — escolher plano (assina de verdade no Stripe) */}
      {passo === 1 ? (
        <div className="space-y-4">
          <p className="text-corpo text-texto-secundario">
            Escolha seu plano para liberar o Kambio. A cobrança é no cartão e
            você pode trocar de plano depois.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <PlanoCard
              nome="Básico"
              precoCentavos={PRECOS.basico}
              itens={[
                "Registro por voz ilimitado",
                "Painel, estoque, fechamento e histórico",
                "Alertas de estoque e retorno",
              ]}
              destaque={false}
              ocupado={ocupado}
              onAssinar={() => assinarPlano("basico")}
            />
            <PlanoCard
              nome="PRO"
              precoCentavos={PRECOS.pro}
              itens={[
                "Tudo do Básico",
                "2 funcionários inclusos",
                "Funcionário a mais por R$ 29,90/mês",
              ]}
              destaque
              ocupado={ocupado}
              onAssinar={() => assinarPlano("pro")}
            />
          </div>
        </div>
      ) : null}

      {/* Passo 2 — catálogo (obrigatório) */}
      {passo === 2 ? (
        <div className="space-y-4">
          <p className="text-corpo text-texto-secundario">
            Cadastre os produtos e serviços que você usa. Dá pra completar ou
            ajustar depois na tela <strong className="text-texto">Estoque</strong>
            .
          </p>

          <Button variant="secundario" size="sm" onClick={adicionarItem}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Adicionar item
          </Button>

          <ul className="space-y-3">
            {itens.map((item) => (
              <li
                key={item.chave}
                className="space-y-3 rounded-2xl border border-linha bg-superficie p-4"
              >
                <div className="flex items-center gap-2">
                  <input
                    value={item.nome}
                    onChange={(e) => atualizarNome(item.chave, e.target.value)}
                    placeholder="Nome do item"
                    aria-label="Nome do item"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                  />
                  <button
                    type="button"
                    onClick={() => apagarItem(item.chave)}
                    aria-label={`Apagar ${item.nome || "item"}`}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                  >
                    <Trash2 className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Campo label="Tipo">
                    <select
                      value={item.tipo}
                      onChange={(e) =>
                        atualizarTipo(
                          item.chave,
                          e.target.value as "produto" | "servico",
                        )
                      }
                      className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
                    >
                      <option value="produto">Produto</option>
                      <option value="servico">Serviço</option>
                    </select>
                  </Campo>
                  {item.tipo === "produto" ? (
                    <Campo label="Custo (R$)">
                      <EntradaReais
                        centavos={item.custoCentavos}
                        onChange={(c) =>
                          atualizarItem(item.chave, "custoCentavos", c)
                        }
                      />
                    </Campo>
                  ) : null}
                  <Campo label="Preço de venda (R$)">
                    <EntradaReais
                      centavos={item.precoCentavos}
                      onChange={(c) =>
                        atualizarItem(item.chave, "precoCentavos", c)
                      }
                    />
                  </Campo>
                </div>
                {item.tipo === "servico" ? (
                  <Campo label="Descrição do serviço (opcional)">
                    <textarea
                      value={item.descricao}
                      onChange={(e) =>
                        atualizarDescricao(item.chave, e.target.value)
                      }
                      rows={3}
                      placeholder="Ex.: Alinhamento com confirmação de folgas e teste de rodagem."
                      className="w-full rounded-xl border border-linha bg-superficie px-3 py-2 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                    />
                    <span className="mt-1 block text-legenda text-texto-secundario">
                      Uma descrição bem feita agrega valor ao seu serviço ao
                      apresentar um orçamento ao cliente!
                    </span>
                  </Campo>
                ) : null}
              </li>
            ))}
          </ul>
          {itens.length === 0 ? (
            <p className="text-corpo text-texto-secundario">
              Nenhum item ainda — toque em “Adicionar item”.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Passo 3 — estoque (pode fazer depois) */}
      {passo === 3 ? (
        <div className="space-y-4">
          <p className="text-corpo text-texto-secundario">
            Quanto você tem hoje de cada produto e a partir de quanto quer ser
            avisado pra repor. <strong>Esse passo pode ficar pra depois</strong>{" "}
            — um funcionário pode fazer a contagem no sistema.
          </p>
          {produtos.length === 0 ? (
            <p className="text-corpo text-texto-secundario">
              Sem produtos no catálogo — nada de estoque pra informar.
            </p>
          ) : (
            <ul className="space-y-3">
              {produtos.map((item) => (
                <li
                  key={item.chave}
                  className="rounded-2xl border border-linha bg-superficie p-4"
                >
                  <p className="font-medium text-texto">
                    {item.nome || "Sem nome"}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <EntradaInteiro
                      label="Tenho agora"
                      valor={item.estoque}
                      onChange={(v) => atualizarItem(item.chave, "estoque", v)}
                    />
                    <EntradaInteiro
                      label="Avisar reposição quando chegar a:"
                      valor={item.estoqueMinimo}
                      onChange={(v) =>
                        atualizarItem(item.chave, "estoqueMinimo", v)
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {/* Passo 4 — custos e taxas (obrigatório) */}
      {passo === 4 ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-grotesk text-corpo font-bold text-principal">
                Custos fixos do mês
              </h3>
              <Button
                variant="secundario"
                size="sm"
                onClick={() =>
                  setCustos((l) => [
                    ...l,
                    { chave: novaChave(), nome: "", valorCentavos: 0 },
                  ])
                }
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
            <ul className="space-y-3">
              {custos.map((c) => {
                const nomeVazio = tentouCustos && c.nome.trim() === "";
                const valorVazio = tentouCustos && c.valorCentavos <= 0;
                return (
                  <li
                    key={c.chave}
                    ref={(el) => {
                      if (el) refsCustos.current.set(c.chave, el);
                      else refsCustos.current.delete(c.chave);
                    }}
                    className="space-y-1"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        value={c.nome}
                        onChange={(e) =>
                          setCustos((l) =>
                            l.map((x) =>
                              x.chave === c.chave
                                ? { ...x, nome: e.target.value }
                                : x,
                            ),
                          )
                        }
                        placeholder="Nome do custo"
                        aria-label="Nome do custo"
                        aria-invalid={nomeVazio}
                        className={`h-12 min-w-0 flex-1 rounded-xl border bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal ${
                          nomeVazio ? "border-erro ring-1 ring-erro" : "border-linha"
                        }`}
                      />
                      <EntradaReais
                        centavos={c.valorCentavos}
                        onChange={(v) =>
                          setCustos((l) =>
                            l.map((x) =>
                              x.chave === c.chave
                                ? { ...x, valorCentavos: v }
                                : x,
                            ),
                          )
                        }
                        estreito
                        invalido={valorVazio}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCustos((l) => l.filter((x) => x.chave !== c.chave))
                        }
                        aria-label="Remover custo"
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                      >
                        <Trash2 className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                    {nomeVazio || valorVazio ? (
                      <p className="text-legenda text-erro">
                        Preencha este campo obrigatório (ou remova a linha).
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {tentouCustos && custos.length === 0 ? (
              <p className="text-legenda text-erro">
                Adicione pelo menos um custo fixo para continuar.
              </p>
            ) : null}
            <p className="text-legenda text-texto-secundario">
              Total por mês:{" "}
              <ValorReais
                centavos={custos.reduce((sm, c) => sm + c.valorCentavos, 0)}
                className="text-texto"
              />
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-grotesk text-corpo font-bold text-principal">
              Taxas da maquininha
            </h3>
            <p className="text-legenda text-texto-secundario">
              Pix e dinheiro não têm taxa. Informe o débito e o crédito em cada
              número de parcelas (em %).
            </p>
            <div className="flex items-center gap-3 rounded-xl border border-linha bg-superficie p-3">
              <span className="flex-1 text-corpo text-texto">Débito</span>
              <EntradaPercentual valor={taxaDebito} onChange={setTaxaDebito} />
            </div>
            <div className="rounded-xl border border-linha bg-superficie p-3">
              <p className="mb-2 text-corpo text-texto">Crédito</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {taxasCredito.map((p, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <span className="w-8 shrink-0 text-legenda text-texto-secundario">
                      {i + 1}x
                    </span>
                    <EntradaPercentual
                      valor={p}
                      rotulo={`Taxa do crédito em ${i + 1}x`}
                      onChange={(v) =>
                        setTaxasCredito((l) =>
                          l.map((x, j) => (j === i ? v : x)),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Passo 5 — convidar equipe (ligado ao plano) */}
      {passo === 5 ? (
        planoLocal === "basico" ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-linha bg-fundo p-4">
              <p className="font-grotesk font-bold text-principal">
                Equipe é do plano PRO
              </p>
              <p className="mt-1 text-corpo text-texto-secundario">
                No PRO você tem 2 funcionários inclusos e pode adicionar mais por
                R$ 29,90/mês cada. No Básico, você registra sozinho.
              </p>
              <Button
                className="mt-3"
                onClick={fazerUpgradePro}
                disabled={ocupado}
              >
                {ocupado ? "Atualizando..." : "Assine o PRO para liberar"}
              </Button>
            </div>
            <p className="text-legenda text-texto-secundario">
              Você também pode pular e convidar a equipe depois pela tela Equipe.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-corpo text-texto-secundario">
              Seu plano PRO inclui{" "}
              <strong className="text-texto">2 funcionários</strong>. A partir do
              3º, cada um custa R$ 29,90/mês.
            </p>
            <Button
              variant="secundario"
              size="sm"
              onClick={adicionarFuncionario}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Adicionar funcionário
            </Button>
            <ul className="space-y-3">
              {funcionarios.map((f, i) => (
                <li
                  key={f.chave}
                  className="space-y-2 rounded-2xl border border-linha bg-superficie p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-legenda font-medium text-texto">
                      Funcionário {i + 1}
                      {i < INCLUSOS_PRO ? " — incluso no plano" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => removerFuncionario(f.chave)}
                      aria-label="Remover funcionário"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-texto-secundario outline-none hover:bg-fundo hover:text-erro focus-visible:ring-2 focus-visible:ring-principal"
                    >
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    value={f.nome}
                    onChange={(e) =>
                      atualizarFuncionario(f.chave, "nome", e.target.value)
                    }
                    placeholder="Nome do funcionário"
                    aria-label="Nome do funcionário"
                    className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                  />
                  <input
                    value={f.email}
                    onChange={(e) =>
                      atualizarFuncionario(f.chave, "email", e.target.value)
                    }
                    type="email"
                    placeholder="E-mail (pra enviar o convite)"
                    aria-label="E-mail do funcionário"
                    className="h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
                  />
                  {i >= INCLUSOS_PRO ? (
                    <p className="text-legenda text-atencao">
                      Investimento por funcionário: R$ 29,90/mês
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            {extras > 0 ? (
              <p className="text-legenda text-texto-secundario">
                {extras} funcionário(s) além dos 2 inclusos:{" "}
                <strong className="text-texto">
                  + {(extras * (PRECOS.funcionarioAdicional / 100))
                    .toFixed(2)
                    .replace(".", ",")}{" "}
                  por mês
                </strong>{" "}
                — já entra na sua assinatura ao enviar o convite.
              </p>
            ) : null}
          </div>
        )
      ) : null}

      {/* Passo 6 — primeira venda */}
      {passo === 6 ? (
        <div className="flex flex-col items-center gap-5 text-center">
          {equipeMsg ? (
            <p className="w-full rounded-xl bg-confirmado/10 px-3 py-2 text-legenda text-confirmado">
              {equipeMsg}
            </p>
          ) : null}
          <p className="max-w-sm text-corpo text-texto-secundario">
            Quase lá! Falta só um passo: instalar o app no seu celular pra
            receber os avisos. Toque em “Continuar”.
          </p>
        </div>
      ) : null}

      {/* Passo 7 — baixar o app (obrigatório) */}
      {passo === 7 ? <BaixarAppOnboarding onPronto={setAppPronto} /> : null}

      {/* Navegação */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linha pt-5">
        <button
          type="button"
          onClick={voltar}
          disabled={passo === 0 || ocupado}
          className="inline-flex items-center gap-1 text-corpo font-medium text-texto-secundario outline-none hover:text-principal focus-visible:text-principal disabled:opacity-40"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar
        </button>

        <div className="flex items-center gap-2">
          {passo === 3 ? (
            <Button
              variant="secundario"
              onClick={() => setPasso(4)}
              disabled={ocupado}
            >
              Fazer depois
            </Button>
          ) : null}
          {passo === 5 ? (
            <Button
              variant="secundario"
              onClick={() => {
                setEquipeMsg(null);
                setPasso(6);
              }}
              disabled={ocupado}
            >
              Pular
            </Button>
          ) : null}

          {passo === 0 ? (
            <Button onClick={concluirEmpresa} disabled={ocupado}>
              {ocupado ? "Criando..." : "Continuar"}
            </Button>
          ) : passo === 1 ? null : passo === 2 ? (
            <Button onClick={avancarCatalogo} disabled={ocupado}>
              Continuar
            </Button>
          ) : passo === 4 ? (
            <Button
              onClick={avancarCustos}
              disabled={ocupado}
              className={
                tentouCustos && custosTemInvalido
                  ? "bg-erro hover:bg-erro/90 focus-visible:ring-erro"
                  : undefined
              }
            >
              Continuar
            </Button>
          ) : passo === 5 ? (
            <Button
              onClick={() =>
                planoLocal === "pro" ? concluirEquipe() : setPasso(6)
              }
              disabled={ocupado}
            >
              {ocupado ? "Enviando..." : "Continuar"}
            </Button>
          ) : passo === 6 ? (
            <Button onClick={() => setPasso(7)} disabled={ocupado}>
              Continuar
            </Button>
          ) : passo === 7 ? (
            <Button onClick={concluir} disabled={ocupado || !appPronto}>
              {ocupado ? "Salvando..." : "Salvar e ir para o painel"}
            </Button>
          ) : (
            <Button onClick={() => setPasso((pp) => pp + 1)} disabled={ocupado}>
              Continuar
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

const entradaClasse =
  "h-[52px] w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal";

function Campo({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-legenda font-medium text-texto">{label}</span>
      {children}
    </label>
  );
}

function PlanoCard({
  nome,
  precoCentavos,
  itens,
  destaque,
  ocupado,
  onAssinar,
}: {
  nome: string;
  precoCentavos: number;
  itens: string[];
  destaque: boolean;
  ocupado: boolean;
  onAssinar: () => void;
}) {
  return (
    <div
      className={
        destaque
          ? "rounded-2xl border-2 border-principal bg-superficie p-4"
          : "rounded-2xl border border-linha bg-superficie p-4"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-grotesk text-corpo font-bold text-principal">
          Kambio {nome}
        </h3>
        {destaque ? (
          <span className="rounded-full bg-destaque px-2 py-0.5 text-legenda font-medium text-white">
            Popular
          </span>
        ) : null}
      </div>
      <p className="mt-1">
        <ValorReais
          centavos={precoCentavos}
          tamanho="titulo"
          className="text-texto"
        />
        <span className="text-corpo text-texto-secundario">/mês</span>
      </p>
      <ul className="mt-3 space-y-1.5">
        {itens.map((it) => (
          <li
            key={it}
            className="flex items-start gap-2 text-legenda text-texto"
          >
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-confirmado"
              strokeWidth={2}
              aria-hidden="true"
            />
            {it}
          </li>
        ))}
      </ul>
      <Button
        className="mt-4 w-full"
        variant={destaque ? "principal" : "secundario"}
        onClick={onAssinar}
        disabled={ocupado}
      >
        {ocupado ? "Abrindo..." : `Assinar o ${nome}`}
      </Button>
    </div>
  );
}

function EntradaReais({
  centavos,
  onChange,
  estreito = false,
  invalido = false,
}: {
  centavos: number;
  onChange: (centavos: number) => void;
  estreito?: boolean;
  invalido?: boolean;
}) {
  const borda = invalido ? "border-erro ring-1 ring-erro" : "border-linha";
  return (
    <input
      type="number"
      min={0}
      step="0.01"
      inputMode="decimal"
      value={centavos > 0 ? centavos / 100 : ""}
      onChange={(e) =>
        onChange(Math.round((parseFloat(e.target.value) || 0) * 100))
      }
      aria-label="Valor em reais"
      aria-invalid={invalido}
      className={`h-12 rounded-xl border bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal ${
        estreito ? "w-28 text-right" : "w-full"
      } ${borda}`}
    />
  );
}

function EntradaPercentual({
  valor,
  onChange,
  rotulo = "Percentual",
}: {
  valor: number;
  onChange: (valor: number) => void;
  rotulo?: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <input
        type="number"
        min={0}
        step="0.1"
        inputMode="decimal"
        value={valor > 0 ? valor : ""}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        aria-label={rotulo}
        className="h-11 w-16 rounded-xl border border-linha bg-superficie px-2 text-right text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
      />
      <span className="text-corpo text-texto-secundario">%</span>
    </div>
  );
}

function EntradaInteiro({
  label,
  valor,
  onChange,
}: {
  label: string;
  valor: number;
  onChange: (valor: number) => void;
}) {
  return (
    <label className="flex h-full flex-col">
      <span className="mb-1.5 block text-legenda font-medium text-texto">
        {label}
      </span>
      <input
        type="number"
        min={0}
        step="1"
        inputMode="numeric"
        value={valor > 0 ? valor : ""}
        onChange={(e) =>
          onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))
        }
        className="mt-auto h-12 w-full rounded-xl border border-linha bg-superficie px-3 text-corpo text-texto outline-none focus-visible:ring-2 focus-visible:ring-principal"
      />
    </label>
  );
}
