// Conversão de áudio do navegador para WAV limpo (mono, 16 kHz) — roda no
// NAVEGADOR (usa Web Audio API). Existe porque o MediaRecorder do Chrome grava
// um .webm "ao vivo", sem cabeçalho de duração correto: em gravações curtas o
// Gemini decodifica inteiro, mas em gravações mais longas ele tende a TRUNCAR e
// "ouvir" só o começo — o que fazia a OS falada mais natural voltar como
// "Não entendi". Decodificando aqui (com o decoder robusto do navegador) e
// reempacotando em WAV, o áudio chega íntegro e com metadados exatos.
//
// WAV é maior que opus, mas 60 s em mono 16 bits a 16 kHz dão ~1,9 MB — ok para
// upload. É o formato de áudio mais previsível para o Gemini aceitar.

const TAXA_ALVO = 16_000; // 16 kHz mono: recomendado para transcrição de voz.

interface JanelaComWebkit {
  AudioContext: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

/**
 * Converte um Blob de áudio gravado (ex.: audio/webm;codecs=opus) em um Blob
 * WAV (audio/wav) mono a 16 kHz. Se qualquer passo falhar, LANÇA — quem chama
 * deve cair de volta para o áudio original em vez de quebrar o fluxo.
 */
export async function blobParaWav(blob: Blob): Promise<Blob> {
  const janela = window as unknown as JanelaComWebkit;
  const CtorContexto = janela.AudioContext ?? janela.webkitAudioContext;
  if (!CtorContexto) {
    throw new Error("Web Audio API indisponível neste navegador.");
  }

  const dados = await blob.arrayBuffer();
  const contexto = new CtorContexto();
  try {
    // decodeAudioData decodifica o container inteiro de forma confiável.
    const bufferOriginal = await contexto.decodeAudioData(dados);
    const amostrasMono = await reamostrarParaMono(bufferOriginal, TAXA_ALVO);
    return codificarWav(amostrasMono, TAXA_ALVO);
  } finally {
    // Libera o contexto; ignorar erro de close não importa para o resultado.
    void contexto.close().catch(() => {});
  }
}

/**
 * Reduz para 1 canal (mono) e reamostra para `taxaAlvo` usando um
 * OfflineAudioContext — ele faz downmix e resample corretamente.
 */
async function reamostrarParaMono(
  buffer: AudioBuffer,
  taxaAlvo: number,
): Promise<Float32Array> {
  const totalAmostras = Math.max(1, Math.ceil(buffer.duration * taxaAlvo));
  const offline = new OfflineAudioContext(1, totalAmostras, taxaAlvo);
  const fonte = offline.createBufferSource();
  fonte.buffer = buffer;
  fonte.connect(offline.destination);
  fonte.start();
  const renderizado = await offline.startRendering();
  return renderizado.getChannelData(0);
}

/** Empacota amostras PCM float (-1..1) em um Blob WAV PCM 16 bits. */
function codificarWav(amostras: Float32Array, taxa: number): Blob {
  const bytesPorAmostra = 2; // PCM 16 bits
  const tamanhoDados = amostras.length * bytesPorAmostra;
  const buffer = new ArrayBuffer(44 + tamanhoDados);
  const view = new DataView(buffer);

  const escreverTexto = (offset: number, texto: string) => {
    for (let i = 0; i < texto.length; i++) {
      view.setUint8(offset + i, texto.charCodeAt(i));
    }
  };

  // Cabeçalho RIFF/WAVE
  escreverTexto(0, "RIFF");
  view.setUint32(4, 36 + tamanhoDados, true);
  escreverTexto(8, "WAVE");
  // Sub-chunk "fmt "
  escreverTexto(12, "fmt ");
  view.setUint32(16, 16, true); // tamanho do fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, taxa, true); // sample rate
  view.setUint32(28, taxa * bytesPorAmostra, true); // byte rate
  view.setUint16(32, bytesPorAmostra, true); // block align
  view.setUint16(34, 16, true); // bits por amostra
  // Sub-chunk "data"
  escreverTexto(36, "data");
  view.setUint32(40, tamanhoDados, true);

  // Amostras float (-1..1) → int16
  let offset = 44;
  for (let i = 0; i < amostras.length; i++) {
    const s = Math.max(-1, Math.min(1, amostras[i] ?? 0));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += bytesPorAmostra;
  }

  return new Blob([view], { type: "audio/wav" });
}
