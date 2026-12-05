import type { MetadataRoute } from 'next'

const SITE = 'https://www.lavemhistoria.com.br'

// A landing e o presente ficam abertos aos buscadores; o app e os links com token, não
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/app/', '/ler/', '/ouvir/', '/colaborar/', '/checkout/', '/equipe/', '/limpar', '/conta-excluida', '/api/']
    },
    sitemap: `${SITE}/sitemap.xml`
  }
}
