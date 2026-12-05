import type { Metadata, Viewport } from "next";
import { Fraunces, IM_Fell_English, Inter } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import TintaFiltro from "@/components/livro/tinta-filtro";
import AvisoCookies from "@/components/analytics/aviso-cookies";
import GoogleAnalytics from "@/components/analytics/google-analytics";
import "./globals.css";

// Tipografia inspirada na Aesop: Suisse Int'l (texto) e Zapf Humanist (títulos) são
// fontes licenciadas, então usamos Inter e Optima, com Belleza onde não há Optima
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

// Teste: Fraunces nos títulos no lugar da Optima/Belleza
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  // Eixos extras: as perguntas do livro usam a versão "WONK", de traço mais irregular
  axes: ["SOFT", "WONK", "opsz"],
});

// Letra de livro antigo, para as respostas: no livro e no cartão onde a pessoa escreve
const fell = IM_Fell_English({
  variable: "--font-fell",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

// O nome sozinho já pertence a um livro infantil no Google: o título diz também o que o produto é
const title = "Lá Vem História: o livro de memórias da sua família, com fotos e voz";
const description =
  "Responda uma pergunta por semana sobre a sua vida e deixe um livro para filhos e netos, com fotos antigas e a sua voz gravada. Grátis por 14 dias.";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.lavemhistoria.com.br"),
  title,
  description,
  // Páginas do app e links com token marcam noindex por conta própria.
  // A imagem do compartilhamento vem de opengraph-image.jpg, nesta pasta
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "Lá Vem História",
    title,
    description,
  },
  twitter: { card: "summary_large_image" },
};

// Cor da barra do navegador no celular: o creme do fundo do site
export const viewport: Viewport = { themeColor: "#fffef2" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${fraunces.variable} ${fell.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {/* Blocks do shadcn/studio usam Tooltip e quebram sem o provider */}
        <TooltipProvider>{children}</TooltipProvider>
        <TintaFiltro />
        {/* Google Analytics só carrega depois que a pessoa aceita no aviso */}
        <AvisoCookies />
        <GoogleAnalytics />
      </body>
    </html>
  );
}
