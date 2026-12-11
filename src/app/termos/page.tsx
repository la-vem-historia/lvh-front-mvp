import type { Metadata } from 'next'

import { PaginaLegalEmBreve } from '@/components/legal/em-breve'

export const metadata: Metadata = {
  title: 'Termos de Uso | Lá Vem História',
  alternates: { canonical: '/termos' },
  robots: { index: false }
}

export default function TermosPage() {
  return <PaginaLegalEmBreve titulo='Termos de Uso' />
}
