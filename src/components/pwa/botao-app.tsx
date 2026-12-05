"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Share, X } from "lucide-react";

import { Button } from "@/components/ui/button";

// Botão único do topo da Conta (patrão e funcionário):
//  - "Baixar app": instala o PWA. Android/Chrome/Edge usam o prompt nativo
//    (beforeinstallprompt). Sem prompt disponível, abrimos uma instrução curta
//    (iPhone/Safari ou "instalar pelo menu do navegador") — iPhone não tem
//    instalação programática.
//  - "Atualizar": aparece só quando há uma versão mais nova publicada (o
//    /api/versao devolve um SHA diferente do que este navegador carregou). Ao
//    tocar, recarrega já na versão nova.
// Dentro do app já instalado (standalone) e sem atualização, não mostra nada.

type PromptInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const VERSAO_CARREGADA = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

function ehIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iPhoneIPad = /iphone|ipad|ipod/i.test(ua);
  // iPad recente se declara "Macintosh"; separa pelo toque.
  const iPadDesktop =
    /Macintosh/.test(ua) &&
    typeof document !== "undefined" &&
    "ontouchend" in document;
  return iPhoneIPad || iPadDesktop;
}

function rodandoInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return standalone || iosStandalone;
}

export function BotaoApp() {
  const [montado, setMontado] = useState(false);
  const [promptInstalar, setPromptInstalar] = useState<PromptInstalar | null>(
    null,
  );
  const [temAtualizacao, setTemAtualizacao] = useState(false);
  const [instalado, setInstalado] = useState(false);
  const [mostrarAjuda, setMostrarAjuda] = useState(false);

  // Tudo que lê navigator/window só depois de montar, pra não quebrar a
  // hidratação (o 1º render no servidor e no cliente é sempre "nada").
  useEffect(() => {
    setMontado(true);
    setInstalado(rodandoInstalado());

    function aoPrompt(e: Event) {
      e.preventDefault();
      setPromptInstalar(e as PromptInstalar);
    }
    function aoInstalar() {
      setPromptInstalar(null);
      setInstalado(true);
    }
    window.addEventListener("beforeinstallprompt", aoPrompt);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPrompt);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  // Confere se há versão nova publicada (novo commit/deploy).
  const checarVersao = useCallback(async () => {
    if (VERSAO_CARREGADA === "dev") return; // local: não há "nova versão"
    try {
      const r = await fetch("/api/versao", { cache: "no-store" });
      if (!r.ok) return;
      const { versao } = (await r.json()) as { versao: string };
      if (versao && versao !== "dev" && versao !== VERSAO_CARREGADA) {
        setTemAtualizacao(true);
      }
    } catch {
      // offline/erro: não oferece atualização
    }
  }, []);

  useEffect(() => {
    if (!montado) return;
    checarVersao();
    function aoVisivel() {
      if (document.visibilityState === "visible") checarVersao();
    }
    document.addEventListener("visibilitychange", aoVisivel);
    return () => document.removeEventListener("visibilitychange", aoVisivel);
  }, [montado, checarVersao]);

  const atualizar = useCallback(async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      // ignora: o reload já busca a versão nova da rede
    }
    window.location.reload();
  }, []);

  const baixar = useCallback(async () => {
    if (promptInstalar) {
      await promptInstalar.prompt();
      try {
        await promptInstalar.userChoice;
      } finally {
        setPromptInstalar(null);
      }
      return;
    }
    // Sem prompt nativo (iPhone, ou navegador que instala pelo menu): instrução.
    setMostrarAjuda(true);
  }, [promptInstalar]);

  if (!montado) return null;

  // 1) Atualização disponível tem prioridade.
  if (temAtualizacao) {
    return (
      <Button size="sm" onClick={atualizar} className="shrink-0">
        <RefreshCw className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Atualizar
      </Button>
    );
  }

  // 2) Já está rodando como app instalado e sem atualização: nada a fazer.
  if (instalado) return null;

  // 3) No navegador: botão de instalar sempre visível.
  return (
    <>
      <Button size="sm" onClick={baixar} className="shrink-0">
        <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Baixar app
      </Button>
      {mostrarAjuda ? (
        <AjudaInstalar
          ios={ehIOS()}
          aoFechar={() => setMostrarAjuda(false)}
        />
      ) : null}
    </>
  );
}

function AjudaInstalar({
  ios,
  aoFechar,
}: {
  ios: boolean;
  aoFechar: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instalar-titulo"
      onClick={aoFechar}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-superficie p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2
            id="instalar-titulo"
            className="font-grotesk text-corpo font-bold text-principal"
          >
            {ios ? "Instalar no iPhone" : "Instalar o app"}
          </h2>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-texto-secundario hover:text-principal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {ios ? (
          <ol className="space-y-3 text-corpo text-texto">
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">1.</span>
              <span className="inline-flex flex-wrap items-center gap-1">
                Toque no botão{" "}
                <Share
                  className="inline h-4 w-4 text-principal"
                  aria-hidden="true"
                />
                <strong>Compartilhar</strong> (embaixo, no Safari).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">2.</span>
              <span>
                Role e toque em <strong>Adicionar à Tela de Início</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">3.</span>
              <span>
                Toque em <strong>Adicionar</strong>. Pronto — o Kambio fica na
                tela do seu celular.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-3 text-corpo text-texto">
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">1.</span>
              <span>
                Abra o menu do navegador (<strong>⋮</strong> ou{" "}
                <strong>Compartilhar</strong>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">2.</span>
              <span>
                Toque em <strong>Instalar app</strong> (ou{" "}
                <strong>Adicionar à tela inicial</strong>).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold text-principal">3.</span>
              <span>Confirme. O Kambio vai pra tela do seu aparelho.</span>
            </li>
          </ol>
        )}

        <Button className="mt-4 w-full" onClick={aoFechar}>
          Entendi
        </Button>
      </div>
    </div>
  );
}
