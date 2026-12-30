import path from "node:path";

import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

import { formatarReais } from "@/lib/utils";
import type { DadosComprovante, LinhaComprovante } from "./comprovante";
import { limparTextos } from "./texto";

// PDF de orçamento, OS e recibo (PLAN-3 Fase 7, refeito na PLAN-11 Fase 3). SÓ valores de venda — nunca custo, taxa
// ou lucro (o `DadosComprovante` nem os tem).
//
// Fonte: as fontes padrão do @react-pdf (Helvetica) NÃO carregam neste ambiente
// (quebra em "unitsPerEm" no textkit, mesmo fora do bundling do Next). Por isso
// registramos as fontes da marca (Inter + Space Grotesk, Identidade visual),
// embutidas no repo em `src/lib/pdf/fontes/`. Os .woff viajam com a função
// serverless via `outputFileTracingIncludes` no next.config.
const dirFontes = path.join(process.cwd(), "src", "lib", "pdf", "fontes");
Font.register({
  family: "Inter",
  fonts: [
    { src: path.join(dirFontes, "Inter-Regular.woff") },
    { src: path.join(dirFontes, "Inter-Bold.woff"), fontWeight: 700 },
  ],
});
Font.register({
  family: "Space Grotesk",
  src: path.join(dirFontes, "SpaceGrotesk-Bold.woff"),
  fontWeight: 700,
});
// Sem hifenização automática (quebra nomes de peça no meio).
Font.registerHyphenationCallback((palavra) => [palavra]);

const C = {
  principal: "#0F2A4A",
  destaque: "#E8590C",
  linha: "#E2E6EC",
  texto: "#0E1726",
  texto2: "#556070",
  fundo: "#F3F5F8",
};

const titulo = {
  fontFamily: "Space Grotesk",
  fontWeight: 700,
  color: C.principal,
} as const;

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingHorizontal: 36,
    paddingBottom: 56, // espaço do rodapé fixo
    fontSize: 10,
    color: C.texto,
    fontFamily: "Inter",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 16,
  },
  headerEsq: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  headerTexto: { flex: 1 },
  headerDir: { alignItems: "flex-end", maxWidth: 190 },
  logo: { width: 52, height: 52, objectFit: "contain" },
  oficina: { ...titulo, fontSize: 16 },
  linhaPequena: { fontSize: 8.5, color: C.texto2, marginTop: 2 },
  titulo: { ...titulo, fontSize: 13, color: C.destaque },
  numero: { ...titulo, fontSize: 13, marginTop: 2 },
  divisor: { height: 1, backgroundColor: C.linha, marginVertical: 14 },
  blocos: { flexDirection: "row", gap: 10, marginBottom: 14 },
  bloco: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.linha,
    borderRadius: 6,
    padding: 10,
  },
  rotulo: { fontSize: 8, color: C.texto2, marginBottom: 3 },
  destaque: { ...titulo, fontSize: 12 },
  recebemos: {
    backgroundColor: C.fundo,
    borderRadius: 6,
    padding: 10,
    marginBottom: 14,
    fontSize: 11,
    lineHeight: 1.4,
  },
  secao: { marginBottom: 12 },
  secaoTitulo: { ...titulo, fontSize: 11, marginBottom: 5 },
  textoLivre: { marginBottom: 2 },
  tabelaHead: {
    flexDirection: "row",
    backgroundColor: C.fundo,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  th: { fontSize: 8, color: C.texto2, fontWeight: 700 },
  linhaItem: {
    flexDirection: "row",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.linha,
  },
  colItem: { flex: 1, paddingRight: 8 },
  codigoItem: { fontSize: 7.5, color: C.texto2, marginTop: 1 },
  colQtd: { width: 40, textAlign: "center" },
  colValor: { width: 80, textAlign: "right" },
  totais: { marginTop: 2, alignItems: "flex-end" },
  totalLinha: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: 220,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  totalRot: { color: C.texto2 },
  totalFinal: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: 220,
    marginTop: 4,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: C.principal,
  },
  totalFinalTexto: { ...titulo, fontSize: 13, color: "#FFFFFF" },
  info: { marginTop: 12, lineHeight: 1.4 },
  infoRotulo: { fontWeight: 700, color: C.principal },
  assinatura: { marginTop: 48, alignItems: "center" },
  assinaturaLinha: {
    width: 260,
    borderTopWidth: 1,
    borderTopColor: C.texto,
    paddingTop: 4,
    textAlign: "center",
  },
  rodape: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: C.texto2,
  },
});

/** Tabela de serviços ou de peças. Linha nunca é cortada na quebra de página. */
function Secao({ titulo, linhas }: { titulo: string; linhas: LinhaComprovante[] }) {
  if (linhas.length === 0) return null;
  const [primeira, ...demais] = linhas;
  return (
    <View style={styles.secao}>
      {/* Título, cabeçalho e 1ª linha andam juntos: nunca sobra título sozinho. */}
      <View wrap={false}>
        <Text style={styles.secaoTitulo}>{titulo}</Text>
        <View style={styles.tabelaHead}>
          <Text style={[styles.th, styles.colItem]}>DESCRIÇÃO</Text>
          <Text style={[styles.th, styles.colQtd]}>QTD</Text>
          <Text style={[styles.th, styles.colValor]}>UNITÁRIO</Text>
          <Text style={[styles.th, styles.colValor]}>TOTAL</Text>
        </View>
        {primeira ? <Linha linha={primeira} /> : null}
      </View>
      {demais.map((l, i) => (
        <Linha key={`${l.descricao}-${i}`} linha={l} />
      ))}
    </View>
  );
}

/** Texto digitado, com parágrafos. Cada linha é um <Text>: a fonte não tem "\n". */
function TextoLivre({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null;
  return (
    <View style={styles.secao}>
      <Text style={styles.secaoTitulo} minPresenceAhead={30}>
        {titulo}
      </Text>
      {texto.split("\n").map((l, i) => (
        <Text key={i} style={styles.textoLivre}>
          {l || " "}
        </Text>
      ))}
    </View>
  );
}

function Linha({ linha }: { linha: LinhaComprovante }) {
  return (
    <View style={styles.linhaItem} wrap={false}>
      <View style={styles.colItem}>
        <Text>{linha.descricao}</Text>
        {linha.codigo ? (
          <Text style={styles.codigoItem}>cód. {linha.codigo}</Text>
        ) : null}
      </View>
      <Text style={styles.colQtd}>{linha.quantidade}</Text>
      <Text style={styles.colValor}>{formatarReais(linha.unitarioCentavos)}</Text>
      <Text style={styles.colValor}>{formatarReais(linha.totalCentavos)}</Text>
    </View>
  );
}

function Bloco({
  rotulo,
  nome,
  linhas,
}: {
  rotulo: string;
  nome: string;
  linhas: string[];
}) {
  return (
    <View style={styles.bloco}>
      <Text style={styles.rotulo}>{rotulo}</Text>
      <Text style={styles.destaque}>{nome}</Text>
      {linhas.map((l) => (
        <Text key={l} style={styles.linhaPequena}>
          {l}
        </Text>
      ))}
    </View>
  );
}

function Documento({
  dados,
  logo,
}: {
  dados: DadosComprovante;
  logo: string | null;
}) {
  const subtotais: [string, number][] = [
    ["Serviços", dados.servicosCentavos],
    ["Peças", dados.pecasCentavos],
    ["Ajuste", dados.ajusteCentavos],
  ];
  return (
    <Document title={[dados.titulo, dados.numero].filter(Boolean).join(" ")}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerEsq}>
            {/* @react-pdf Image não é <img> do DOM (não tem alt). */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo ? <Image src={logo} style={styles.logo} /> : null}
            <View style={styles.headerTexto}>
              <Text style={styles.oficina}>{dados.oficina.nome}</Text>
              {dados.oficina.linhas.map((l) => (
                <Text key={l} style={styles.linhaPequena}>
                  {l}
                </Text>
              ))}
            </View>
          </View>
          <View style={styles.headerDir}>
            <Text style={styles.titulo}>{dados.titulo}</Text>
            {dados.numero ? (
              <Text style={styles.numero}>{dados.numero}</Text>
            ) : null}
            {dados.datas.map((d) => (
              <Text key={d.rotulo} style={styles.linhaPequena}>
                {d.rotulo}: {d.valor}
              </Text>
            ))}
          </View>
        </View>
        <View style={styles.divisor} />

        {dados.cliente || dados.veiculo ? (
          <View style={styles.blocos} wrap={false}>
            {dados.cliente ? (
              <Bloco
                rotulo="CLIENTE"
                nome={dados.cliente.nome}
                linhas={dados.cliente.linhas}
              />
            ) : null}
            {dados.veiculo ? (
              <Bloco
                rotulo="VEÍCULO"
                nome={dados.veiculo.placa}
                linhas={dados.veiculo.linhas}
              />
            ) : null}
          </View>
        ) : null}

        {dados.recebemos ? (
          <Text style={styles.recebemos}>{dados.recebemos}</Text>
        ) : null}

        <TextoLivre titulo="Relato do cliente" texto={dados.relato} />

        <Secao titulo="Serviços" linhas={dados.servicos} />
        <Secao titulo="Peças" linhas={dados.pecas} />

        {/* Fora do bloco que não quebra: um texto longo pode passar de página. */}
        <TextoLivre titulo="Observações" texto={dados.observacoes} />

        {/* Do total à assinatura vai tudo junto: se não couber, desce inteiro pra
            próxima página, e a assinatura nunca fica sozinha. */}
        <View wrap={false}>
          <View style={styles.totais}>
            {subtotais.map(([rotulo, valor]) =>
              valor !== 0 ? (
                <View key={rotulo} style={styles.totalLinha}>
                  <Text style={styles.totalRot}>{rotulo}</Text>
                  <Text>{formatarReais(valor)}</Text>
                </View>
              ) : null,
            )}
            <View style={styles.totalFinal}>
              <Text style={styles.totalFinalTexto}>Total</Text>
              <Text style={styles.totalFinalTexto}>
                {formatarReais(dados.totalCentavos)}
              </Text>
            </View>
          </View>

          {dados.pagamento ? (
            <Text style={styles.info}>
              <Text style={styles.infoRotulo}>Pagamento: </Text>
              {dados.pagamento}
            </Text>
          ) : null}
          {dados.garantia ? (
            <Text style={styles.info}>
              <Text style={styles.infoRotulo}>Garantia: </Text>
              {dados.garantia}
            </Text>
          ) : null}

          <View style={styles.assinatura}>
            <Text style={styles.assinaturaLinha}>{dados.assinatura}</Text>
          </View>
        </View>

        <View style={styles.rodape} fixed>
          <Text>Este documento não é nota fiscal.</Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              totalPages > 1 ? `Página ${pageNumber} de ${totalPages}` : ""
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/** Gera o PDF (Buffer) do comprovante. */
export async function gerarPdfBuffer(
  dados: DadosComprovante,
  logo: string | null,
): Promise<Buffer> {
  return renderToBuffer(<Documento dados={limparTextos(dados)} logo={logo} />);
}
