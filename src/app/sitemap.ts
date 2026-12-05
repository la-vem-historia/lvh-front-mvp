import type { MetadataRoute } from 'next'

const SITE = 'https://www.lavemhistoria.com.br'

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE}/presente`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/entrar`, changeFrequency: 'yearly', priority: 0.3 }
  ]
}
