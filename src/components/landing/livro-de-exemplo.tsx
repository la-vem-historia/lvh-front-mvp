'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'

import { LIVRO_EXEMPLO } from '@/components/landing/livro-exemplo'

// O modo de leitura abre sobre o document.body e lê as preferências do localStorage: só existe no navegador
const LeituraImersiva = dynamic(() => import('@/components/livro/leitura-imersiva'), { ssr: false })

// O livro da Maria aberto no mesmo modo de leitura de quem recebe um livro: quem visita folheia antes de começar o seu.
// O X volta para a seção "O livro" da landing, de onde sai o botão para esta página
const LivroDeExemplo = () => {
  const router = useRouter()

  return (
    <LeituraImersiva
      book={LIVRO_EXEMPLO}
      caption='Livro de exemplo · As histórias da Maria são inventadas'
      onClose={() => router.push('/#o-livro')}
    />
  )
}

export default LivroDeExemplo
