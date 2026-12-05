import type { MetadataRoute } from 'next'

import { SITE } from '@/lib/seo'

// Só as páginas que valem a pena achar pela busca. /entrar fica de fora: é uma tela de login
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/presente`, changeFrequency: 'monthly', priority: 0.7 }
  ]
}
