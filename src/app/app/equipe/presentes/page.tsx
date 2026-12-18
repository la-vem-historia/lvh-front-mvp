import type { Metadata } from 'next'

import PresentesEquipe from '@/components/app/equipe/presentes'

export const metadata: Metadata = {
  title: 'Códigos de presente | Lá Vem História',
  robots: { index: false }
}

// Só para a equipe (role "admin" no banco). A página confere com a API e manda os outros para o início
export default function PresentesEquipePage() {
  return <PresentesEquipe />
}
