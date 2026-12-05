import type { MetadataRoute } from 'next'

import { SITE } from '@/lib/seo'

// A landing e o presente ficam abertos aos buscadores; o app, não.
// Os links com token (/ler, /ouvir, /colaborar) ficam liberados aqui de propósito: as páginas têm noindex,
// e o Google só lê o noindex se puder abrir a página. Bloqueado aqui, um link publicado por alguém
// poderia aparecer na busca como "indexada, mas bloqueada pelo robots.txt"
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/app/', '/checkout/', '/equipe/', '/limpar', '/conta-excluida', '/api/']
    },
    sitemap: `${SITE}/sitemap.xml`
  }
}
