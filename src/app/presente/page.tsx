import type { Metadata } from 'next'

import ComprarPresente from '@/components/presente/comprar-presente'
import PresenteHeader from '@/components/presente/presente-header'

import { parseGiftMonths } from '@/lib/lvh/presente'

export const metadata: Metadata = {
  title: 'Livro de memórias de presente para mãe, pai e avós | Lá Vem História',
  description:
    'Dê 1, 3, 6 ou 12 meses de Lá Vem História para a sua mãe, o seu pai ou os seus avós contarem a história deles, com fotos e a própria voz. O cartão vai por e-mail ou em PDF para imprimir.',
  // As escolhas de meses e a volta do pagamento chegam na query string: o endereço oficial é um só
  alternates: { canonical: '/presente' }
}

// ?meses=3, 6 ou 12 chega da escolha feita na landing; ?checkout=<id> na volta da página de pagamento
export default async function PresentePage({ searchParams }: PageProps<'/presente'>) {
  const { meses, checkout, cancelado } = await searchParams

  return (
    <div className='flex min-h-svh flex-col'>
      <PresenteHeader />
      <main className='mx-auto w-full max-w-6xl px-4 pb-24 max-md:pb-16 sm:px-6 lg:px-8'>
        <ComprarPresente
          initialMonths={parseGiftMonths(meses)}
          checkoutId={typeof checkout === 'string' ? checkout : undefined}
          checkoutCanceled={cancelado === '1'}
        />
      </main>
    </div>
  )
}
