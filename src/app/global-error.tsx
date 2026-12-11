'use client'

import { useEffect } from 'react'

import { TelaErro } from '@/components/estado/tela-erro'

import './globals.css'

// Erro no layout raiz: esta tela substitui o layout inteiro, por isso traz o próprio <html> e <body>
export default function GlobalError({
  error,
  unstable_retry
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <html lang='pt-BR'>
      <body className='antialiased'>
        <TelaErro tentarDeNovo={unstable_retry} />
      </body>
    </html>
  )
}
