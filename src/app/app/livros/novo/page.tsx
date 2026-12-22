import type { Metadata } from 'next'

import BoasVindas from '@/components/app/boas-vindas'
import TravaEdicao from '@/components/app/assinatura/trava-edicao'
import VoltarAoInicio from '@/components/app/voltar-ao-inicio'

export const metadata: Metadata = {
  title: 'Novo livro | Lá Vem História'
}

// ?de=<id>: veio da conclusão de um livro, e as respostas dele já vêm marcadas para aproveitar.
// Começar um livro é escrever: com o teste encerrado ou a assinatura terminada, aparece o paywall.
// A página não tem o cabeçalho do app, então o paywall leva o link de volta ao início
export default async function NovoLivroPage(props: PageProps<'/app/livros/novo'>) {
  const { de } = await props.searchParams

  return (
    <TravaEdicao saida={<VoltarAoInicio />}>
      <BoasVindas newBook copyFromId={typeof de === 'string' ? de : undefined} />
    </TravaEdicao>
  )
}
