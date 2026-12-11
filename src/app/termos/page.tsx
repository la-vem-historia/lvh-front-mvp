import type { Metadata } from 'next'

import PaginaLegal from '@/components/legal/pagina-legal'

import { LEGAL_DRAFT } from '@/lib/legal'
import { lerTextoLegal } from '@/lib/legal-texto'

export const metadata: Metadata = {
  title: 'Termos de Uso | Lá Vem História',
  description:
    'As regras do Lá Vem História: conta, planos, cancelamento, cartão-presente, seu conteúdo e contato de legado.',
  alternates: { canonical: '/termos' },
  // O rascunho em revisão não entra na busca
  robots: { index: !LEGAL_DRAFT }
}

export default function TermosPage() {
  return (
    <PaginaLegal
      titulo='Termos de Uso'
      texto={lerTextoLegal('termos')}
      outra={{ titulo: 'Política de Privacidade', href: '/privacidade' }}
    />
  )
}
