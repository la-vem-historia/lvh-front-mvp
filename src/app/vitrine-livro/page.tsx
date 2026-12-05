import { notFound } from 'next/navigation'

import Vitrine, { type CenaParams } from '@/components/landing/vitrine-livro'

// Estúdio de fotos do livro, só no ambiente de desenvolvimento: monta uma cena do livro de exemplo da Maria
// (fechado, aberto, à noite, em cada cor) para gerar as imagens estáticas da landing. Em produção a página não existe
export default async function VitrineLivroPage({
  searchParams
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  if (process.env.NODE_ENV === 'production') notFound()

  const params = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
  ) as CenaParams

  return <Vitrine params={params} />
}
