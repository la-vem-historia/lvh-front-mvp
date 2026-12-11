'use client'

import { useEffect } from 'react'

import { TelaErro } from '@/components/estado/tela-erro'

// Erro em qualquer página do site ou do app: troca a tela padrão do Next, em inglês, pela nossa
export default function ErrorPage({
  error,
  unstable_retry
}: {
  error: Error & { digest?: string }
  unstable_retry: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return <TelaErro tentarDeNovo={unstable_retry} />
}
