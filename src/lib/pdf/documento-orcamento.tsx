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
import type { DadosComprovante } from "./comprovante";

// PDF do orçamento/OS (PLAN-3 Fase 7). SÓ valores de venda — nunca custo, taxa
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

const styles = StyleSheet.create({
  page: { padding: 36, fontSize: 10, color: C.texto, fontFamily: "Inter" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  headerEsq: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 48, height: 48, objectFit: "contain" },
  oficina: {
    fontSize: 16,
    fontFamily: "Space Grotesk",
    fontWeight: 700,
    color: C.principal,
  },
  titulo: {
    fontSize: 13,
    fontFamily: "Space Grotesk",
    fontWeight: 700,
    color: C.destaque,
  },
  data: { fontSize: 9, color: C.texto2, marginTop: 2, textAlign: "right" },
  divisor: { height: 1, backgroundColor: C.linha, marginBottom: 12 },
  bloco: { marginBottom: 12 },
  rotulo: { fontSize: 8, color: C.texto2, marginBottom: 2 },
  placa: {
    fontSize: 13,
    fontFamily: "Space Grotesk",
    fontWeight: 700,
    color: C.principal,
  },
  linhaInfo: { fontSize: 10, color: C.texto2 },
  tabelaHead: {
    flexDirection: "row",
    backgroundColor: C.fundo,
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 4,
  },
  th: { fontSize: 8, color: C.texto2, fontFamily: "Inter", fontWeight: 700 },
  linhaItem: {
    flexDirection: "row",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.linha,
  },
  colItem: { flex: 1 },
  codigoItem: { fontSize: 7, color: C.texto2, marginTop: 1 },
  colQtd: { width: 48, textAlign: "center" },
  colValor: { width: 90, textAlign: "right" },
  totais: { marginTop: 12, alignItems: "flex-end" },
  totalLinha: {
    flexDirection: "row",
    justifyContent: "space-between",
    width: 220,
    paddingVertical: 2,
  },
  totalRot: { fontSize: 10, color: C.texto2 },
  totalVal: { fontSize: 10, color: C.texto },
  totalFinalRot: {
    fontSize: 12,
    fontFamily: "Space Grotesk",
    fontWeight: 700,
    color: C.principal,
  },
  totalFinalVal: {
    fontSize: 12,
    fontFamily: "Space Grotesk",
    fontWeight: 700,
    color: C.principal,
  },
  pagamento: { marginTop: 14, fontSize: 10, color: C.texto },
  rodape: { marginTop: 24, fontSize: 8, color: C.texto2, textAlign: "center" },
});

function Documento({
  dados,
  logo,
}: {
  dados: DadosComprovante;
  logo: string | null;
}) {
  const titulo =
    dados.tipo === "orcamento"
      ? "ORÇAMENTO"
      : dados.tipo === "recibo"
        ? "RECIBO DE ENTREGA"
        : "ORDEM DE SERVIÇO";
  const rodape =
    dados.tipo === "orcamento"
      ? "Orçamento sem compromisso. Valores sujeitos a confirmação."
      : dados.tipo === "recibo"
        ? "Recibo de entrega do serviço. Obrigado pela preferência."
        : "Obrigado pela preferência.";
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.headerEsq}>
            {/* @react-pdf Image não é <img> do DOM (não tem alt). */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo ? <Image src={logo} style={styles.logo} /> : null}
            <Text style={styles.oficina}>{dados.oficina}</Text>
          </View>
          <View>
            <Text style={styles.titulo}>{titulo}</Text>
            <Text style={styles.data}>{dados.dataRotulo}</Text>
          </View>
        </View>
        <View style={styles.divisor} />

        <View style={styles.bloco}>
          {dados.placa ? <Text style={styles.placa}>{dados.placa}</Text> : null}
          {dados.veiculo ? (
            <Text style={styles.linhaInfo}>{dados.veiculo}</Text>
          ) : null}
          {dados.cliente ? (
            <Text style={styles.linhaInfo}>Cliente: {dados.cliente}</Text>
          ) : null}
        </View>

        <View style={styles.tabelaHead}>
          <Text style={[styles.th, styles.colItem]}>ITEM</Text>
          <Text style={[styles.th, styles.colQtd]}>QTD</Text>
          <Text style={[styles.th, styles.colValor]}>VALOR</Text>
        </View>
        {dados.itens.map((it, i) => (
          <View key={`${it.descricao}-${i}`} style={styles.linhaItem}>
            <View style={styles.colItem}>
              <Text>{it.descricao}</Text>
              {it.codigo ? (
                <Text style={styles.codigoItem}>cód. {it.codigo}</Text>
              ) : null}
            </View>
            <Text style={styles.colQtd}>{it.quantidade}</Text>
            <Text style={styles.colValor}>
              {formatarReais(it.totalCentavos)}
            </Text>
          </View>
        ))}

        <View style={styles.totais}>
          {dados.produtosCentavos > 0 ? (
            <View style={styles.totalLinha}>
              <Text style={styles.totalRot}>Produtos</Text>
              <Text style={styles.totalVal}>
                {formatarReais(dados.produtosCentavos)}
              </Text>
            </View>
          ) : null}
          {dados.maoDeObraCentavos > 0 ? (
            <View style={styles.totalLinha}>
              <Text style={styles.totalRot}>Mão de obra</Text>
              <Text style={styles.totalVal}>
                {formatarReais(dados.maoDeObraCentavos)}
              </Text>
            </View>
          ) : null}
          {dados.ajusteCentavos !== 0 ? (
            <View style={styles.totalLinha}>
              <Text style={styles.totalRot}>Ajuste</Text>
              <Text style={styles.totalVal}>
                {formatarReais(dados.ajusteCentavos)}
              </Text>
            </View>
          ) : null}
          <View style={styles.totalLinha}>
            <Text style={styles.totalFinalRot}>Total</Text>
            <Text style={styles.totalFinalVal}>
              {formatarReais(dados.totalCentavos)}
            </Text>
          </View>
        </View>

        {dados.tipo !== "orcamento" ? (
          <Text style={styles.pagamento}>Pagamento: {dados.pagamento}</Text>
        ) : null}

        <Text style={styles.rodape}>{rodape}</Text>
      </Page>
    </Document>
  );
}

/** Gera o PDF (Buffer) do comprovante. */
export async function gerarPdfBuffer(
  dados: DadosComprovante,
  logo: string | null,
): Promise<Buffer> {
  return renderToBuffer(<Documento dados={dados} logo={logo} />);
}
