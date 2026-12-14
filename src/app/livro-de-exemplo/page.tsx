import type { Metadata } from 'next'

import LivroDeExemplo from '@/components/landing/livro-de-exemplo'

export const metadata: Metadata = {
  title: 'Folheie um livro de exemplo | Lá Vem História',
  description:
    'Veja por dentro um livro do Lá Vem História: capa, sumário, capítulos, histórias com fotos e a voz de quem conta.',
  alternates: { canonical: '/livro-de-exemplo' }
}

export default function LivroDeExemploPage() {
  return (
    <>
      <h1 className='sr-only'>Livro de exemplo do Lá Vem História</h1>
      <LivroDeExemplo />
    </>
  )
}
