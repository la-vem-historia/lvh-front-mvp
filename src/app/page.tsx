import type { Metadata } from 'next'

import Header from '@/components/shadcn-studio/blocks/hero-section-29/header'
import type { Navigation } from '@/components/shadcn-studio/blocks/hero-navigation-02'

import ComoFunciona from '@/components/landing/como-funciona'
import Duvidas from '@/components/landing/duvidas'
import Hero from '@/components/landing/hero'
import OLivro from '@/components/landing/o-livro'
import OndeLer from '@/components/landing/onde-ler'
import Planos from '@/components/landing/planos'
import Presente from '@/components/landing/presente'
import Rodape from '@/components/landing/rodape'
import { MotionRoot } from '@/components/landing/motion'

import { JsonLd, SITE } from '@/lib/seo'
import { GIFT_OPTIONS, MONTHLY_PRICE } from '@/lib/lvh/presente'

const navigationData: Navigation[] = [
  { title: 'Como funciona', href: '#como-funciona' },
  { title: 'O livro', href: '#o-livro' },
  { title: 'Planos', href: '#planos' },
  { title: 'Presente', href: '#presente' },
  { title: 'Dúvidas', href: '#duvidas' }
]

// Endereço oficial da landing, para o Google não contar duas vezes (com e sem www, com âncoras)
export const metadata: Metadata = {
  alternates: { canonical: '/' }
}

// Quem é o site e o que ele vende, para os buscadores. O FAQ tem o próprio JSON-LD, em duvidas.tsx
const ANNUAL_PRICE = GIFT_OPTIONS.find(option => option.months === 12)!.price

const jsonLd = [
  {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE}/#organizacao`,
    name: 'Lá Vem História',
    url: SITE,
    logo: `${SITE}/apple-icon.png`,
    email: 'ola@lavemhistoria.com.br'
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Lá Vem História',
    url: SITE,
    inLanguage: 'pt-BR',
    publisher: { '@id': `${SITE}/#organizacao` }
  },
  {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Lá Vem História: livro de memórias da família',
    description:
      'Perguntas semanais sobre a sua vida que viram um livro digital para filhos e netos, com fotos, a sua voz gravada, EPUB para Kindle e PDF para imprimir.',
    image: `${SITE}/opengraph-image.jpg`,
    // O Google espera o tipo Brand aqui: apontar para a Organization gerou aviso no Search Console
    brand: { '@type': 'Brand', name: 'Lá Vem História' },
    offers: [
      { '@type': 'Offer', name: 'Plano mensal', price: MONTHLY_PRICE.toFixed(2), priceCurrency: 'BRL', url: `${SITE}/#planos` },
      { '@type': 'Offer', name: 'Plano anual', price: ANNUAL_PRICE.toFixed(2), priceCurrency: 'BRL', url: `${SITE}/#planos` }
    ]
  }
]

export default function Home() {
  return (
    <MotionRoot>
      <JsonLd data={jsonLd} />
      <div className='bg-cream flex flex-col'>
        <Header navigationData={navigationData} />
        <main className='mt-20 flex flex-1 flex-col'>
          <Hero />
          <ComoFunciona />
          <OLivro />
          <OndeLer />
          <Planos />
          <Presente />
          <Duvidas />
        </main>
        <Rodape />
      </div>
    </MotionRoot>
  )
}
