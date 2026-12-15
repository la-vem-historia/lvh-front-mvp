import type { MetadataRoute } from 'next'

import { PESSOAS } from '@/lib/lvh/perguntas-publicas'
import { SITE } from '@/lib/seo'

// Só as páginas que valem a pena achar pela busca. /entrar fica de fora: é uma tela de login
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/presente`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/livro-de-exemplo`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/perguntas`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE}/ajuda`, changeFrequency: 'monthly', priority: 0.5 },
    ...PESSOAS.map(pessoa => ({
      url: `${SITE}/perguntas/${pessoa.slug}`,
      changeFrequency: 'monthly' as const,
      priority: 0.8
    }))
  ]
}
