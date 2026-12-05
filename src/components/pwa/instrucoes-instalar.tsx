import { Share } from "lucide-react";

// Passo a passo de instalação do PWA. Mesmo conteúdo no modal da Conta
// (botao-app → AjudaInstalar) e no passo "Baixar o app" do onboarding, pra não
// divergir. iPhone/Safari não tem instalação programática → instrução manual.

export function InstrucoesInstalar({ ios }: { ios: boolean }) {
  if (ios) {
    return (
      <ol className="space-y-3 text-corpo text-texto">
        <li className="flex items-start gap-2">
          <span className="font-bold text-principal">1.</span>
          <span className="inline-flex flex-wrap items-center gap-1">
            Toque no botão{" "}
            <Share className="inline h-4 w-4 text-principal" aria-hidden="true" />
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
            Toque em <strong>Adicionar</strong>. Pronto — o Kambio fica na tela do
            seu celular.
          </span>
        </li>
      </ol>
    );
  }

  return (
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
  );
}
