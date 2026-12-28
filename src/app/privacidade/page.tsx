import type { Metadata } from 'next'

import PaginaLegal from '@/components/legal/pagina-legal'

import { LEGAL_DRAFT } from '@/lib/legal'
import { lerTextoLegal } from '@/lib/legal-texto'

export const metadata: Metadata = {
  title: 'Política de Privacidade | Lá Vem História',
  description:
    'Quais dados o Lá Vem História coleta, para que usa, com quem compartilha, por quanto tempo guarda e como você exerce os seus direitos.',
  alternates: { canonical: '/privacidade' },
  // O rascunho em revisão não entra na busca
  robots: { index: !LEGAL_DRAFT }
}

export default function PrivacidadePage() {
  return (
    <PaginaLegal
      titulo='Política de Privacidade'
      texto={lerTextoLegal('privacidade')}
      outra={{ titulo: 'Termos de Uso', href: '/termos' }}
    />
  )
}
