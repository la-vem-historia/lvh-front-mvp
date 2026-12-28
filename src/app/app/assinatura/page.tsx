import type { Metadata } from 'next'

import Assinatura from '@/components/app/assinatura/assinatura'

export const metadata: Metadata = {
  title: 'Assinatura | Lá Vem História'
}

// Voltas do Stripe: ?checkout=<id da sessão> do checkout pago, ?checkout=cancelado&cancelado=1 quando a pessoa
// desistiu lá, e ?cartao=1 do portal, depois de trocar o cartão
export default async function AssinaturaPage({ searchParams }: PageProps<'/app/assinatura'>) {
  const { checkout, cancelado, cartao } = await searchParams
  const canceled = cancelado === '1'

  return (
    <Assinatura
      returnedFrom={cartao === '1' ? 'cartao' : typeof checkout === 'string' ? 'assinatura' : undefined}
      checkoutId={typeof checkout === 'string' && !canceled && checkout.startsWith('cs_') ? checkout : undefined}
      checkoutCanceled={canceled}
    />
  )
}
