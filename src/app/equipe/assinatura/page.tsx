import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import Estados from '@/components/app/assinatura/estados'

export const metadata: Metadata = {
  title: 'Estados da assinatura | Lá Vem História',
  robots: { index: false }
}

// Página da equipe: fora de /app para abrir sem conta. Só existe no computador (npm run dev): o site
// publicado não tem mais senha da equipe, então em produção ela responde 404.
// ?estado=<id> abre num estado; &captura=1 mostra só as telas dele, para tirar a imagem
export default async function EstadosPage({ searchParams }: PageProps<'/equipe/assinatura'>) {
  if (process.env.NODE_ENV === 'production') notFound()

  const { estado, captura } = await searchParams

  return <Estados initialId={typeof estado === 'string' ? estado : undefined} capture={captura === '1'} />
}
