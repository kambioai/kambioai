"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  ehIOS,
  rodandoInstalado,
  type PromptInstalar,
} from "@/components/pwa/instalar";
import { InstrucoesInstalar } from "@/components/pwa/instrucoes-instalar";

// Passo "Baixar o app" do onboarding (PLAN-5): reusa o MESMO botão e o MESMO
// passo a passo da Conta. É obrigatório — o onboarding só libera o "Continuar"
// quando o app foi instalado. Como o iPhone/Safari NÃO expõe nenhum evento de
// instalação (e navegadores sem o prompt nativo também não), além da detecção
// automática (Android/Chrome/Edge via `appinstalled`) existe uma confirmação
// manual ("Já adicionei o app") — a única forma de não prender esses aparelhos.
export function BaixarAppOnboarding({
  onPronto,
}: {
  onPronto: (pronto: boolean) => void;
}) {
  const [montado, setMontado] = useState(false);
  const [prompt, setPrompt] = useState<PromptInstalar | null>(null);
  const [instalado, setInstalado] = useState(false);
  const [confirmado, setConfirmado] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    setMontado(true);
    setIos(ehIOS());
    if (rodandoInstalado()) setInstalado(true);

    function aoPrompt(e: Event) {
      e.preventDefault();
      setPrompt(e as PromptInstalar);
    }
    function aoInstalar() {
      setPrompt(null);
      setInstalado(true);
    }
    window.addEventListener("beforeinstallprompt", aoPrompt);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPrompt);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  // Pronto = instalação detectada (Android) OU confirmada na mão (iPhone/PC).
  const pronto = instalado || confirmado;
  useEffect(() => {
    onPronto(pronto);
  }, [pronto, onPronto]);

  const baixar = useCallback(async () => {
    if (prompt) {
      await prompt.prompt();
      try {
        await prompt.userChoice;
      } finally {
        setPrompt(null);
      }
    }
    // Sem prompt nativo (iPhone, ou navegador que instala pelo menu): o passo a
    // passo abaixo já fica visível na tela.
  }, [prompt]);

  if (!montado) return null;

  // Já está rodando como app instalado: nada a fazer, pode seguir.
  if (instalado) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-confirmado/30 bg-confirmado/10 p-4">
        <Check
          className="mt-0.5 h-5 w-5 shrink-0 text-confirmado"
          strokeWidth={2}
          aria-hidden="true"
        />
        <div>
          <p className="font-grotesk font-bold text-principal">
            App instalado
          </p>
          <p className="mt-1 text-corpo text-texto-secundario">
            Tudo certo — você já pode finalizar e começar a usar.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-corpo text-texto-secundario">
        Instale o Kambio no seu celular pra receber os{" "}
        <strong className="text-texto">avisos</strong> (OS paga, mudança de
        status, lembretes). Sem o app instalado, as notificações não chegam.
      </p>

      <Button className="w-full" onClick={baixar}>
        <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        Baixar app
      </Button>

      <div className="rounded-2xl border border-linha bg-superficie p-4">
        <p className="mb-3 font-grotesk font-bold text-principal">
          {ios ? "Como instalar no iPhone" : "Como instalar"}
        </p>
        <InstrucoesInstalar ios={ios} />
      </div>

      {/* Confirmação manual: iPhone/computador não têm evento de instalação. */}
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-linha bg-fundo p-4">
        <input
          type="checkbox"
          checked={confirmado}
          onChange={(e) => setConfirmado(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-principal"
        />
        <span className="text-corpo text-texto">
          Já adicionei o Kambio à tela de início do meu celular.
        </span>
      </label>
    </div>
  );
}
