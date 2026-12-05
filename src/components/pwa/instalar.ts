// Helpers de instalação do PWA, compartilhados pelo botão da Conta (botao-app)
// e pelo passo "Baixar o app" do onboarding. Sem estado — só leem navigator/
// window com guarda de SSR.

export type PromptInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function ehIOS(): boolean {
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

export function rodandoInstalado(): boolean {
  if (typeof window === "undefined") return false;
  const standalone = window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return standalone || iosStandalone;
}
