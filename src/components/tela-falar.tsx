"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Keyboard,
  Mic,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";

import {
  CartaoConfirmacao,
  type DadosConfirmacao,
} from "@/components/cartao-confirmacao/cartao-confirmacao";
import { CartaoLembrete } from "@/components/cartao-confirmacao/cartao-lembrete";
import {
  ModalCorrigir,
  type ItemCatalogoEdit,
} from "@/components/cartao-confirmacao/modal-corrigir";
import { ModalCadastrarItem } from "@/components/cartao-confirmacao/modal-cadastrar-item";
import {
  ModalCorrigirLembrete,
  type LembreteEdit,
} from "@/components/cartao-confirmacao/modal-corrigir-lembrete";
import { BotaoLogo } from "@/components/botao-logo/botao-logo";
import { Button } from "@/components/ui/button";
import { Esqueleto } from "@/components/ui/esqueleto";
import type { VarianteFuncionario } from "@/lib/dados";
import type { IntentOS } from "@/server/voz-core";
import type { TipoItem } from "@/types";

interface CartaoVoz {
  placa: string | null;
  modelo: string | null;
  marca: string | null;
  ano: number | null;
  km: number | null;
  cliente: string | null;
  pagamentoRotulo: string;
  itens: {
    descricao: string;
    quantidade: number;
    precoCentavos: number;
    foraDoCatalogo: boolean;
    tipo: TipoItem | null;
    codigo: string | null;
    aplicacaoRotulo: string | null;
    opcoes:
      { varianteId: string; rotulo: string; precoCentavos: number }[] | null;
    semVariante: boolean;
  }[];
  totalCentavos: number;
  custoTotalCentavos: number;
  taxaCentavos: number;
  lucroCentavos: number;
  mostrarDinheiro: boolean;
  transcricao: string;
  avisos: string[];
  intent: IntentOS;
}

interface CartaoLembreteDados {
  texto: string;
  quandoISO: string;
  quandoRotulo: string;
  placa: string | null;
  avisos: string[];
}

/** Um exemplo mostrado na tela inicial (M4.2): tipo + frase. */
export interface ExemploFala {
  tipo: string;
  frase: string;
}

type Modo =
  | "inicio"
  | "preparando"
  | "gravando"
  | "processando"
  | "cartao"
  | "lembrete"
  | "salvo";

// Áudio SEM limite de duração: a gravação só para quando o usuário manda.
// Abaixo disso o áudio é silêncio/mic mudo: nem vale mandar pro Whisper.
const TAMANHO_MINIMO_AUDIO = 1200;

function mmss(seg: number): string {
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Mic só funciona em contexto seguro (https/localhost). No celular via IP da
 * rede (http) o `mediaDevices` nem existe → melhor avisar do que "não entendi". */
function micDisponivel(): boolean {
  if (typeof navigator === "undefined") return false;
  if (typeof window !== "undefined" && window.isSecureContext === false)
    return false;
  return Boolean(navigator.mediaDevices?.getUserMedia);
}

/** Escolhe um formato que ESTE navegador grava de verdade (iOS = mp4, resto =
 * webm/opus). Sem isso, alguns navegadores geram áudio vazio. */
function escolherMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidatos = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
  ];
  for (const c of candidatos) {
    if (MediaRecorder.isTypeSupported?.(c)) return c;
  }
  return undefined;
}

/**
 * Registro por voz (CLAUDE.md §6). Grava no navegador (sem limite de tempo) ou digita →
 * servidor interpreta (Gemini) e calcula → cartão de confirmação → grava a OS.
 * Tudo que funciona por voz também funciona digitando.
 */
export function TelaFalar({
  exemplos,
  logoUrl,
  podeEditarLogo = false,
  catalogo = [],
  variantesPorItem = {},
}: {
  exemplos: ExemploFala[];
  logoUrl: string | null;
  /** Só o patrão pode subir/trocar a logo (CLAUDE.md §11). O funcionário não vê
   * o botão — mas a logo que o patrão subiu ainda sai no PDF que ele gera. */
  podeEditarLogo?: boolean;
  /** Catálogo + variantes pro modal "Corrigir" (adicionar item / trocar peça),
   * igual ao editor do Pátio. — Fase 2f. */
  catalogo?: ItemCatalogoEdit[];
  variantesPorItem?: Record<string, VarianteFuncionario[]>;
}) {
  const router = useRouter();
  const [modo, setModo] = useState<Modo>("inicio");
  const [erro, setErro] = useState<string | null>(null);
  const [cartao, setCartao] = useState<CartaoVoz | null>(null);
  // Id da linha de uso da IA (PLAN-6 F1): acompanha o cartão pra marcar
  // `corrigido=true` quando o usuário edita o cartão (recalcular).
  const [usoIaId, setUsoIaId] = useState<string | null>(null);
  const [lembrete, setLembrete] = useState<CartaoLembreteDados | null>(null);
  const [digitando, setDigitando] = useState(false);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [editandoLembrete, setEditandoLembrete] = useState(false);
  const [cadastrandoItem, setCadastrandoItem] = useState<number | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [msgSalvo, setMsgSalvo] = useState(
    "A OS foi salva e o estoque foi atualizado.",
  );

  const gravadorRef = useRef<MediaRecorder | null>(null);
  const pedacosRef = useRef<Blob[]>([]);
  const canceladoRef = useRef(false);
  const intervaloRef = useRef<number | null>(null);
  const prepRef = useRef<number | null>(null);
  // Trava o desligamento automático da tela do celular enquanto grava: sem isso,
  // o auto-bloqueio (ex.: 30 s) oculta a aba, o navegador suspende a página e o
  // MediaRecorder para — a gravação era interrompida sozinha. — Fix tela.
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  function limparTimers() {
    if (intervaloRef.current !== null)
      window.clearInterval(intervaloRef.current);
    if (prepRef.current !== null) window.clearTimeout(prepRef.current);
    intervaloRef.current = null;
    prepRef.current = null;
  }

  /** Pede pro sistema NÃO apagar a tela enquanto grava (Screen Wake Lock API).
   * Mantém a aba visível, então o MediaRecorder continua capturando. */
  async function manterTelaAcesa() {
    try {
      if ("wakeLock" in navigator) {
        wakeLockRef.current = await navigator.wakeLock.request("screen");
      }
    } catch {
      // O navegador pode negar (bateria baixa, sem suporte): seguimos sem travar.
    }
  }

  /** O Wake Lock cai quando a aba fica oculta; ao voltar visível, reativa se
   * ainda estiver gravando. Referência estável (ref) pra dar removeEventListener. */
  const reativarTelaRef = useRef(() => {
    if (
      document.visibilityState === "visible" &&
      gravadorRef.current?.state === "recording"
    ) {
      void manterTelaAcesa();
    }
  });

  /** Libera a trava da tela quando a gravação termina/cancela. */
  function liberarTela() {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", reativarTelaRef.current);
    }
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
  }

  async function iniciarGravacao() {
    setErro(null);
    canceladoRef.current = false;
    // Contexto inseguro (http no celular) → mic não existe/fica mudo. Avisa
    // claro e já abre o campo de digitar, em vez de falhar como "não entendi".
    if (!micDisponivel()) {
      setErro(
        "O microfone só funciona em conexão segura (https) ou pelo app instalado. Você pode digitar abaixo.",
      );
      setDigitando(true);
      return;
    }
    try {
      // Deixa o processamento padrão LIGADO (echo/noise/auto-gain): o auto-gain
      // garante volume suficiente pro Whisper não "ouvir" silêncio e alucinar.
      // A primeira palavra (a placa) é protegida pelo WARM-UP abaixo, não por
      // desligar o ganho. Mono, 16 kHz, que é o ideal pra transcrição.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      const mime = escolherMime();
      const mr = new MediaRecorder(
        stream,
        mime ? { mimeType: mime } : undefined,
      );
      pedacosRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) pedacosRef.current.push(e.data);
      };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        limparTimers();
        liberarTela();
        // Cancelado pelo usuário: descarta sem chamar a IA (M4.1).
        if (canceladoRef.current) {
          canceladoRef.current = false;
          return;
        }
        // Envia o áudio NATIVO do MediaRecorder (webm no desktop, mp4 no iOS).
        // O Whisper do Groq aceita esses formatos direto. NÃO converter pra WAV:
        // o OfflineAudioContext a 16 kHz produzia SILÊNCIO em alguns celulares
        // (iOS não o suporta), e o áudio do funcionário no telefone chegava mudo
        // → Whisper alucinava "E aí". — PLAN-2 Fase 10.
        const audio = new Blob(pedacosRef.current, {
          type: mr.mimeType || "audio/webm",
        });
        // Áudio minúsculo = silêncio/mic mudo: avisa direto, sem gastar Whisper
        // (que alucinaria uma OS falsa a partir do silêncio).
        if (audio.size < TAMANHO_MINIMO_AUDIO) {
          setErro("Não ouvi nada. Fale de novo, mais perto do microfone.");
          setModo("inicio");
          return;
        }
        setModo("processando");
        await enviar({ audio });
      };
      gravadorRef.current = mr;
      // timeslice curto: o Chrome passa a emitir dados desde o 1º instante.
      mr.start(100);
      // Impede o celular de apagar a tela (e suspender a gravação) enquanto grava.
      void manterTelaAcesa();
      document.addEventListener("visibilitychange", reativarTelaRef.current);
      setSegundos(0);
      // Warm-up: o microfone leva um instante pra captar de verdade. Só
      // liberamos a fala ("Pode falar") depois disso, pra não perder a placa.
      setModo("preparando");
      prepRef.current = window.setTimeout(() => {
        if (gravadorRef.current?.state !== "recording" || canceladoRef.current)
          return;
        setModo("gravando");
        // Timer visível (M4.4): conta os segundos. Sem teto — grava até o usuário
        // tocar em parar.
        intervaloRef.current = window.setInterval(() => {
          setSegundos((s) => s + 1);
        }, 1000);
      }, 600);
    } catch {
      setErro("Não consegui acessar o microfone. Você pode digitar abaixo.");
      setDigitando(true);
    }
  }

  function pararGravacao() {
    limparTimers();
    if (gravadorRef.current?.state === "recording") gravadorRef.current.stop();
    setModo("processando");
  }

  function cancelarGravacao() {
    canceladoRef.current = true;
    limparTimers();
    if (gravadorRef.current?.state === "recording") gravadorRef.current.stop();
    setSegundos(0);
    setModo("inicio");
  }

  async function enviar(entrada: { audio?: Blob; texto?: string }) {
    setModo("processando");
    setErro(null);
    try {
      const fd = new FormData();
      if (entrada.audio) {
        // Extensão conforme o formato real (o Groq usa o nome do arquivo).
        const t = entrada.audio.type;
        const ext =
          t.includes("mp4") || t.includes("m4a")
            ? "m4a"
            : t.includes("ogg")
              ? "ogg"
              : t.includes("wav")
                ? "wav"
                : "webm";
        fd.append("audio", entrada.audio, `fala.${ext}`);
      }
      if (entrada.texto) fd.append("texto", entrada.texto);
      const res = await fetch("/api/voz", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setErro(json.erro ?? "Não entendi. Tente de novo ou digite.");
        setModo("inicio");
        return;
      }
      if (json.tipo === "lembrete") {
        setLembrete(json.lembrete as CartaoLembreteDados);
        setModo("lembrete");
        return;
      }
      setCartao(json.cartao as CartaoVoz);
      setUsoIaId(typeof json.usoIaId === "string" ? json.usoIaId : null);
      setModo("cartao");
    } catch {
      setErro("Falha de conexão. Tente de novo.");
      setModo("inicio");
    }
  }

  /** Aplica a correção do modal: o servidor recalcula o dinheiro (M4). */
  async function aplicarCorrecao(novo: IntentOS) {
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch("/api/voz/recalcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // usoIaId marca que o usuário corrigiu o cartão da IA (métrica do admin).
        body: JSON.stringify({ intent: novo, usoIaId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErro(json.erro ?? "Não consegui recalcular. Tente de novo.");
        setSalvando(false);
        return;
      }
      setCartao(json.cartao as CartaoVoz);
      setEditando(false);
      setSalvando(false);
    } catch {
      setErro("Falha de conexão ao recalcular.");
      setSalvando(false);
    }
  }

  /** SKU (Fase 2): usuário escolheu a versão da peça → seta a variante e
   * recalcula no servidor (que resolve preço/código pela variante). */
  async function aoEscolherVariante(idx: number, varianteId: string) {
    if (!cartao) return;
    const novoIntent: IntentOS = {
      ...cartao.intent,
      itens: cartao.intent.itens.map((it, i) =>
        i === idx ? { ...it, varianteId } : it,
      ),
    };
    await aplicarCorrecao(novoIntent);
  }

  /** PLAN-11: usuário disse se o item avulso é peça ou serviço. */
  async function aoEscolherTipo(idx: number, tipo: TipoItem) {
    if (!cartao) return;
    await aplicarCorrecao({
      ...cartao.intent,
      itens: cartao.intent.itens.map((it, i) =>
        i === idx ? { ...it, tipo } : it,
      ),
    });
  }

  /** M4.7: item fora do catálogo foi cadastrado → re-casa na OS e recalcula. */
  async function aoCadastrarItem(novoId: string) {
    if (!cartao || cadastrandoItem === null) return;
    const idx = cadastrandoItem;
    const novoIntent: IntentOS = {
      ...cartao.intent,
      itens: cartao.intent.itens.map((it, i) =>
        i === idx ? { ...it, itemId: novoId, descricao: "" } : it,
      ),
    };
    setCadastrandoItem(null);
    await aplicarCorrecao(novoIntent);
  }

  async function confirmar() {
    if (!cartao) return;
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch("/api/voz/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent: cartao.intent,
          origem: digitando ? "manual" : "voz",
        }),
      });
      if (!res.ok) {
        setErro("Não consegui salvar. Tente de novo.");
        setSalvando(false);
        return;
      }
      setSalvando(false);
      setMsgSalvo("A OS foi salva e o estoque foi atualizado.");
      setModo("salvo");
      router.refresh();
    } catch {
      setErro("Falha de conexão ao salvar.");
      setSalvando(false);
    }
  }

  /** Gera o PDF do orçamento/OS a partir do cartão confirmado (M5 / Fase 7). */
  async function gerarPdf() {
    if (!cartao) return;
    setGerandoPdf(true);
    setErro(null);
    try {
      const res = await fetch("/api/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: cartao.intent }),
      });
      if (!res.ok) {
        setErro("Não consegui gerar o PDF. Tente de novo.");
        setGerandoPdf(false);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const nome =
        cartao.pagamentoRotulo === "Orçamento" ? "orcamento.pdf" : "os.pdf";
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setGerandoPdf(false);
    } catch {
      setErro("Falha ao gerar o PDF.");
      setGerandoPdf(false);
    }
  }

  async function confirmarLembrete() {
    if (!lembrete) return;
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch("/api/lembrete/confirmar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          texto: lembrete.texto,
          quandoISO: lembrete.quandoISO,
          placa: lembrete.placa,
        }),
      });
      if (!res.ok) {
        setErro("Não consegui salvar o lembrete. Tente de novo.");
        setSalvando(false);
        return;
      }
      setSalvando(false);
      setMsgSalvo(
        `Lembrete criado para ${lembrete.quandoRotulo}. Você será avisado.`,
      );
      setModo("salvo");
      router.refresh();
    } catch {
      setErro("Falha de conexão ao salvar.");
      setSalvando(false);
    }
  }

  /** Aplica a correção do modal de lembrete (texto/data/placa) — sem servidor. */
  function aplicarCorrecaoLembrete(novo: LembreteEdit) {
    setLembrete((atual) =>
      atual
        ? {
            ...atual,
            texto: novo.texto,
            quandoISO: novo.quandoISO,
            quandoRotulo: novo.quandoRotulo,
            placa: novo.placa,
            avisos: [], // o usuário corrigiu: zera os avisos da IA
          }
        : atual,
    );
    setEditandoLembrete(false);
  }

  function recomecar() {
    setCartao(null);
    setUsoIaId(null);
    setLembrete(null);
    setTexto("");
    setErro(null);
    setDigitando(false);
    setEditando(false);
    setEditandoLembrete(false);
    setCadastrandoItem(null);
    setModo("inicio");
  }

  // ----- Cartão -----
  if (modo === "cartao" && cartao) {
    const dados: DadosConfirmacao = {
      placa: cartao.placa ?? "Sem placa",
      modelo: cartao.modelo ?? "",
      marca: cartao.marca,
      ano: cartao.ano,
      km: cartao.km,
      cliente: cartao.cliente,
      pagamento: cartao.pagamentoRotulo,
      itens: cartao.itens,
      totalCentavos: cartao.totalCentavos,
      custoCentavos: cartao.custoTotalCentavos,
      taxaCentavos: cartao.taxaCentavos,
    };
    return (
      <section className="space-y-4">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Confere aí
        </h1>
        {cartao.avisos.length > 0 ? (
          <ul className="space-y-1 rounded-xl bg-atencao-fundo px-3 py-2">
            {cartao.avisos.map((a, i) => (
              <li
                key={i}
                className="flex items-center gap-2 text-legenda text-atencao"
              >
                <TriangleAlert
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                {a}
              </li>
            ))}
          </ul>
        ) : null}
        {erro ? (
          <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}
        <CartaoConfirmacao
          dados={dados}
          mostrarDinheiro={cartao.mostrarDinheiro}
          onConfirmar={confirmar}
          onCorrigir={() => setEditando(true)}
          onCadastrarItem={
            cartao.mostrarDinheiro ? (i) => setCadastrandoItem(i) : undefined
          }
          onEscolherVariante={aoEscolherVariante}
          onEscolherTipo={aoEscolherTipo}
          onGerarPdf={gerarPdf}
          gerandoPdf={gerandoPdf}
          salvando={salvando}
        />
        <button
          type="button"
          onClick={recomecar}
          className="mx-auto block text-legenda text-texto-secundario underline-offset-2 hover:underline"
        >
          Começar de novo
        </button>

        {editando ? (
          <ModalCorrigir
            intent={cartao.intent}
            rotulos={cartao.itens.map((i) => i.descricao)}
            catalogo={catalogo}
            variantesPorItem={variantesPorItem}
            ocupado={salvando}
            onAplicar={aplicarCorrecao}
            onFechar={() => setEditando(false)}
          />
        ) : null}

        {cadastrandoItem !== null ? (
          <ModalCadastrarItem
            nomeInicial={cartao.itens[cadastrandoItem]?.descricao ?? ""}
            onCadastrado={aoCadastrarItem}
            onFechar={() => setCadastrandoItem(null)}
          />
        ) : null}
      </section>
    );
  }

  // ----- Cartão de lembrete -----
  if (modo === "lembrete" && lembrete) {
    return (
      <section className="space-y-4">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Confere aí
        </h1>
        {lembrete.avisos.length > 0 ? (
          <ul className="space-y-1 rounded-xl bg-atencao-fundo px-3 py-2">
            {lembrete.avisos.map((a, i) => (
              <li
                key={i}
                className="flex items-center gap-2 text-legenda text-atencao"
              >
                <TriangleAlert
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                {a}
              </li>
            ))}
          </ul>
        ) : null}
        {erro ? (
          <p className="rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}
        <CartaoLembrete
          dados={{
            texto: lembrete.texto,
            quandoRotulo: lembrete.quandoRotulo,
            placa: lembrete.placa,
          }}
          onConfirmar={confirmarLembrete}
          onCorrigir={() => setEditandoLembrete(true)}
          salvando={salvando}
        />
        <button
          type="button"
          onClick={recomecar}
          className="mx-auto block text-legenda text-texto-secundario underline-offset-2 hover:underline"
        >
          Começar de novo
        </button>

        {editandoLembrete ? (
          <ModalCorrigirLembrete
            lembrete={{
              texto: lembrete.texto,
              quandoISO: lembrete.quandoISO,
              quandoRotulo: lembrete.quandoRotulo,
              placa: lembrete.placa,
            }}
            ocupado={salvando}
            onAplicar={aplicarCorrecaoLembrete}
            onFechar={() => setEditandoLembrete(false)}
          />
        ) : null}
      </section>
    );
  }

  // ----- Salvo -----
  if (modo === "salvo") {
    return (
      <section className="flex min-h-[60dvh] flex-col items-center justify-center gap-5 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-confirmado/10 text-confirmado">
          <CheckCircle2
            className="h-9 w-9"
            strokeWidth={2}
            aria-hidden="true"
          />
        </div>
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Registrado!
        </h1>
        <p className="max-w-sm text-corpo text-texto-secundario">{msgSalvo}</p>
        <Button onClick={recomecar}>Registrar outro</Button>
      </section>
    );
  }

  // ----- Processando -----
  if (modo === "processando") {
    return (
      <section className="space-y-4">
        <h1 className="font-grotesk text-titulo font-bold text-principal">
          Entendendo...
        </h1>
        <Esqueleto className="h-28 w-full rounded-2xl" />
        <Esqueleto className="h-40 w-full rounded-2xl" />
      </section>
    );
  }

  // ----- Início / preparando / gravando -----
  const gravando = modo === "gravando";
  const preparando = modo === "preparando";
  const ativo = gravando || preparando;
  return (
    <div className="flex min-h-[78dvh] flex-col">
      {/* Título da seção: topo à esquerda, indica que o usuário está em "Falar". */}
      <h1 className="font-grotesk text-titulo font-bold text-principal">
        Falar
      </h1>

      {/* Exemplos (M4.2): área central que cresce e centraliza a lista, pra o
          espaço acima (título) e abaixo (botão) ficarem iguais. */}
      <div className="flex flex-1 items-center justify-center">
        {!ativo && exemplos.length > 0 ? (
          <div className="w-full max-w-sm space-y-2 text-left">
            <p className="text-legenda font-medium text-texto-secundario">
              Exemplos:
            </p>
            <ul className="space-y-2">
              {exemplos.map((ex) => (
                <li
                  key={ex.tipo}
                  className="rounded-xl border border-linha bg-superficie px-3 py-2"
                >
                  <span className="block text-legenda font-medium text-principal">
                    {ex.tipo}
                  </span>
                  <span className="block text-legenda text-texto-secundario">
                    “{ex.frase}”
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <section className="flex flex-col items-center gap-6 text-center">
        {erro ? (
          <p className="max-w-sm rounded-xl bg-erro-fundo px-3 py-2 text-legenda text-erro">
            {erro}
          </p>
        ) : null}

        {/* Timer visível durante a gravação (M4.4) */}
        {gravando ? (
          <div
            className="flex items-center gap-2 rounded-full bg-fundo px-4 py-1.5"
            role="timer"
            aria-live="polite"
          >
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-destaque" />
            <span className="font-grotesk text-titulo font-bold tabular-nums text-principal">
              {mmss(segundos)}
            </span>
          </div>
        ) : preparando ? (
          <div className="flex items-center gap-2 rounded-full bg-fundo px-4 py-1.5">
            <span className="h-2.5 w-2.5 animate-ping rounded-full bg-destaque" />
            <span className="text-legenda font-medium text-texto-secundario">
              Preparando o microfone…
            </span>
          </div>
        ) : null}

        {ativo ? (
          <button
            type="button"
            onClick={pararGravacao}
            disabled={preparando}
            aria-label="Parar e enviar"
            className="grid h-24 w-24 animate-pulse place-items-center rounded-full bg-destaque text-white shadow-lg shadow-destaque/30 disabled:opacity-70"
          >
            <Square
              className="h-9 w-9"
              fill="currentColor"
              aria-hidden="true"
            />
          </button>
        ) : (
          <button
            type="button"
            onClick={iniciarGravacao}
            aria-label="Começar a falar"
            className="grid h-24 w-24 place-items-center rounded-full bg-destaque text-white shadow-lg shadow-destaque/30 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-destaque focus-visible:ring-offset-2"
          >
            <Mic className="h-10 w-10" strokeWidth={2} aria-hidden="true" />
          </button>
        )}

        {gravando ? (
          <div className="flex flex-col items-center gap-3">
            <p className="text-corpo font-medium text-principal">
              Pode falar!{" "}
              <span className="font-normal text-texto-secundario">
                Toque no quadrado pra enviar
              </span>
            </p>
            <Button
              variant="secundario"
              onClick={cancelarGravacao}
              className="gap-2"
            >
              <X className="h-5 w-5" aria-hidden="true" />
              Cancelar
            </Button>
          </div>
        ) : preparando ? (
          <p className="text-legenda text-texto-secundario">
            Espere o “Pode falar” pra não perder a placa…
          </p>
        ) : (
          <p className="text-legenda text-texto-secundario">Toque e fale</p>
        )}

        {/* Digitar */}
        {digitando ? (
          <div className="w-full max-w-sm space-y-2">
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={3}
              placeholder='Ex.: "Honda CG placa ABC1D23, troquei a pastilha, 150 no crédito em 2x"'
              className="w-full rounded-xl border border-linha bg-superficie p-3 text-corpo text-texto outline-none placeholder:text-texto-secundario focus-visible:ring-2 focus-visible:ring-principal"
            />
            <Button
              className="w-full"
              onClick={() => texto.trim() && enviar({ texto })}
              disabled={texto.trim() === ""}
            >
              Interpretar
            </Button>
          </div>
        ) : !ativo ? (
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <button
              type="button"
              onClick={() => setDigitando(true)}
              className="inline-flex items-center gap-2 text-corpo font-medium text-principal outline-none hover:underline focus-visible:underline"
            >
              <Keyboard className="h-5 w-5" aria-hidden="true" />
              Prefiro digitar
            </button>
            {podeEditarLogo ? <BotaoLogo logoUrlInicial={logoUrl} /> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
