import type { Metadata } from 'next'

import { PaginaLegalEmBreve } from '@/components/legal/em-breve'

export const metadata: Metadata = {
  title: 'Política de Privacidade | Lá Vem História',
  alternates: { canonical: '/privacidade' },
  robots: { index: false }
}

export default function PrivacidadePage() {
  return <PaginaLegalEmBreve titulo='Política de Privacidade' />
}
