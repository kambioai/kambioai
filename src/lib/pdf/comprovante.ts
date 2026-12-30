// Dados do PDF de orçamento, OS e recibo (PLAN-11 Fase 3). Função PURA que monta
// o que vai no papel a partir SÓ dos valores de VENDA — por construção, custo,
// taxa e lucro NUNCA entram aqui (a entrada nem os tem), então o funcionário
// também gera. Campo vazio não aparece: nada de "CNPJ: —".

import {
  formatarCep,
  formatarCnpj,
  formatarDocumento,
  formatarNumeroOS,
  formatarTelefone,
} from "@/lib/formato";
import type { OSDocumento } from "@/lib/os/documento";
import { rotuloFormaCompleta } from "@/lib/rotulos";
import { formatarReais } from "@/lib/utils";

/** Orçamento, OS ou recibo de entrega. */
export type TipoComprovante = "orcamento" | "os" | "recibo";

/** Dados da oficina como estão no cadastro (Conta → Empresa). */
export interface OficinaDocumento {
  nome: string;
  telefone: string | null;
  cnpj: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  garantiaDias: number | null;
  garantiaTexto: string | null;
  orcamentoValidadeDias: number | null;
}

export interface LinhaComprovante {
  descricao: string;
  codigo: string | null;
  quantidade: number;
  unitarioCentavos: number;
  totalCentavos: number;
}

export interface CampoComprovante {
  rotulo: string;
  valor: string;
}

export interface DadosComprovante {
  tipo: TipoComprovante;
  titulo: string;
  /** "Nº 0042" — null no PDF gerado antes de salvar. */
  numero: string | null;
  datas: CampoComprovante[];
  oficina: { nome: string; linhas: string[] };
  cliente: { nome: string; linhas: string[] } | null;
  veiculo: { placa: string; linhas: string[] } | null;
  /** Só no recibo: "Recebemos de Fulano a quantia de R$ X…". */
  recebemos: string | null;
  /** O que o cliente reclamou (não sai no recibo). */
  relato: string | null;
  servicos: LinhaComprovante[];
  pecas: LinhaComprovante[];
  servicosCentavos: number;
  pecasCentavos: number;
  /** Total cobrado − soma dos itens (0 = bate; negativo = cobrou menos). */
  ajusteCentavos: number;
  totalCentavos: number;
  pagamento: string | null;
  garantia: string | null;
  observacoes: string | null;
  assinatura: string;
  nomeArquivo: string;
}

const UM_DIA = 24 * 60 * 60 * 1000;

function data(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

const dias = (n: number) => (n === 1 ? "1 dia" : `${n} dias`);

function linhasOficina(o: OficinaDocumento): string[] {
  const contato = [
    o.telefone ? formatarTelefone(o.telefone) : null,
    o.cnpj ? `CNPJ ${formatarCnpj(o.cnpj)}` : null,
  ];
  // A cidade é texto livre: se já terminar com a UF ("Rio Preto - SP"), não repete.
  const temUf =
    o.uf && o.cidade
      ? new RegExp(`[\\s/,-]${o.uf}$`, "i").test(o.cidade.trim())
      : false;
  const endereco = [
    [o.logradouro, o.numero].filter(Boolean).join(", "),
    o.bairro,
    [o.cidade, temUf ? null : o.uf].filter(Boolean).join("/"),
    o.cep ? `CEP ${formatarCep(o.cep)}` : null,
  ];
  return [contato, endereco]
    .map((partes) => partes.filter(Boolean).join(" · "))
    .filter((l) => l !== "");
}

function textoGarantia(
  o: OficinaDocumento,
  entregueEm: string | null,
): string | null {
  const prazo = o.garantiaDias
    ? entregueEm
      ? `${dias(o.garantiaDias)}, até ${data(
          new Date(new Date(entregueEm).getTime() + o.garantiaDias * UM_DIA),
        )}.`
      : `${dias(o.garantiaDias)} a partir da entrega.`
    : null;
  if (!prazo && !o.garantiaTexto) return null;
  return [prazo, o.garantiaTexto, "Sem prejuízo da garantia prevista em lei."]
    .filter(Boolean)
    .join(" ");
}

export function montarComprovante(entrada: {
  oficina: OficinaDocumento;
  /** A OS salva, ou a da voz ainda sem salvar (sem número e sem datas). */
  os: Omit<OSDocumento, "id">;
  /** Pediu o recibo — só vale com a OS entregue. */
  recibo: boolean;
  hoje: Date;
}): DadosComprovante {
  const { oficina, os } = entrada;
  const tipo: TipoComprovante =
    entrada.recibo && os.status === "entregue"
      ? "recibo"
      : os.status === "orcamento"
        ? "orcamento"
        : "os";

  // Lista explícita de campos: nada além de venda segue pro PDF.
  const linhas = os.itens.map((it) => ({
    servico: it.tipo === "servico", // avulso "a definir" fica junto das peças
    linha: {
      descricao: it.descricao,
      codigo: it.codigo,
      quantidade: it.quantidade,
      unitarioCentavos: it.precoCentavos,
      totalCentavos: it.precoCentavos * it.quantidade,
    },
  }));
  const servicos = linhas.filter((l) => l.servico).map((l) => l.linha);
  const pecas = linhas.filter((l) => !l.servico).map((l) => l.linha);
  const soma = (ls: LinhaComprovante[]) =>
    ls.reduce((s, l) => s + l.totalCentavos, 0);
  const servicosCentavos = soma(servicos);
  const pecasCentavos = soma(pecas);

  const criada = os.criadoEm ? new Date(os.criadoEm) : entrada.hoje;
  const balcao = !os.placa;
  const datas: CampoComprovante[] = [];
  if (tipo === "orcamento") {
    datas.push({ rotulo: "Emissão", valor: data(criada) });
    if (oficina.orcamentoValidadeDias) {
      datas.push({
        rotulo: "Válido até",
        valor: data(
          new Date(criada.getTime() + oficina.orcamentoValidadeDias * UM_DIA),
        ),
      });
    }
  } else {
    datas.push({ rotulo: balcao ? "Data" : "Entrada", valor: data(criada) });
    if (tipo === "recibo" && !balcao && os.entregueEm) {
      datas.push({ rotulo: "Entrega", valor: data(new Date(os.entregueEm)) });
    }
  }

  const numero = os.numero != null ? formatarNumeroOS(os.numero) : null;
  const pagamento =
    tipo !== "orcamento" && os.forma
      ? rotuloFormaCompleta(os.forma, os.parcelas)
      : null;

  return {
    tipo,
    titulo:
      tipo === "orcamento"
        ? "ORÇAMENTO"
        : tipo === "recibo"
          ? "RECIBO DE ENTREGA"
          : "ORDEM DE SERVIÇO",
    numero: numero ? `Nº ${numero}` : null,
    datas,
    oficina: { nome: oficina.nome, linhas: linhasOficina(oficina) },
    cliente: os.cliente
      ? {
          nome: os.cliente.nome,
          linhas: [
            os.cliente.telefone ? formatarTelefone(os.cliente.telefone) : null,
            os.cliente.documento ? formatarDocumento(os.cliente.documento) : null,
          ].filter((l): l is string => l !== null),
        }
      : null,
    veiculo: os.placa
      ? {
          placa: os.placa,
          linhas: [
            [os.marca, os.modelo, os.ano].filter(Boolean).join(" "),
            os.km != null ? `${os.km.toLocaleString("pt-BR")} km` : "",
          ].filter((l) => l !== ""),
        }
      : null,
    recebemos:
      tipo === "recibo"
        ? `Recebemos ${os.cliente ? `de ${os.cliente.nome} ` : ""}a quantia de ${formatarReais(
            os.totalCentavos,
          )}${numero ? `, referente à OS nº ${numero}` : ""}.`
        : null,
    relato: tipo === "recibo" ? null : os.relato,
    servicos,
    pecas,
    servicosCentavos,
    pecasCentavos,
    ajusteCentavos: os.totalCentavos - servicosCentavos - pecasCentavos,
    totalCentavos: os.totalCentavos,
    pagamento,
    garantia: tipo === "orcamento" ? null : textoGarantia(oficina, os.entregueEm),
    observacoes: os.observacoes,
    assinatura:
      tipo !== "recibo" && os.status !== "entregue"
        ? "Autorizo o serviço"
        : balcao
          ? "Recebi os produtos"
          : "Retirei o veículo",
    nomeArquivo: `${[tipo, numero].filter(Boolean).join("-")}.pdf`,
  };
}
