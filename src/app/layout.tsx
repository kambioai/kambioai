import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";

import { RegistrarSW } from "@/components/registrar-sw";
import { SemScrollNumero } from "@/components/sem-scroll-numero";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["700"],
  variable: "--font-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  ),
  title: "Kambio",
  description:
    "Registre serviços, controle o lucro, o estoque e o caixa da sua oficina pela voz.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kambio",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F2A4A",
  width: "device-width",
  initialScale: 1,
  // Zoom desligado em todo o app (navegador E app instalado): evita o zoom
  // automático no foco de campo e o pinça-zoom que desenquadram as telas. Decisão
  // do dono — o app é feito pra caber em 360px sem precisar de zoom.
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      {/* suppressHydrationWarning: extensões de navegador (ex.: ColorZilla)
          injetam atributos no <body> antes do React; isso silencia só esse
          aviso de atributo neste elemento, sem esconder erros dos componentes. */}
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${spaceGrotesk.variable} font-sans antialiased`}
      >
        {children}
        <RegistrarSW />
        <SemScrollNumero />
      </body>
    </html>
  );
}
