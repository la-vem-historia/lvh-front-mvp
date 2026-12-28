import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Há um package-lock.json solto na pasta do usuário; sem isto o Next sobe a raiz do projeto até lá
const root = process.cwd();

// Cabeçalhos de segurança em todas as páginas. Nenhum deles limita scripts, estilos ou imagens (isso pediria
// nonce em todo script do Next e do Google Analytics); eles fecham o que não usamos:
// - ninguém coloca o site dentro de um iframe (clickjacking)
// - o navegador não "adivinha" tipo de arquivo, e não vaza o endereço completo da página para outros sites
// - microfone só para o próprio site (ditado e gravação de voz); câmera e localização, para ninguém
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Rascunho das páginas legais (aviso e marcadores em amarelo). Passa também para o navegador, que mostra o
  // endereço pendente no rodapé. Na publicação final, LEGAL_DRAFT=false na Vercel
  env: { LEGAL_DRAFT: process.env.LEGAL_DRAFT ?? "true" },
  turbopack: { root },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  outputFileTracingRoot: root,
  // Só em dev: deixa abrir o servidor pelo IP da rede local (ex.: no celular, no mesmo Wi-Fi)
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  images: {
    remotePatterns: [
      // Imagens usadas pelos blocks do shadcn/studio
      { protocol: "https", hostname: "images.unsplash.com" },
      // Assets servidos pelo Figma MCP local (/ftc), só em dev
      ...(isDev
        ? [{ protocol: "http" as const, hostname: "localhost", port: "3845" }]
        : []),
    ],
    // Next 16 bloqueia imagens de IP local por padrão; liberado só em dev para o /ftc
    dangerouslyAllowLocalIP: isDev,
  },
};

export default nextConfig;
