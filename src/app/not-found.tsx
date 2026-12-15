import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import Logo from '@/components/shadcn-studio/logo'

import livroRasgado from '@/assets/nao-encontrada/livro-rasgado.webp'

export const metadata: Metadata = {
  title: 'Página não encontrada | Lá Vem História'
}

// Página de endereço que não existe: em português, com caminho de volta para a landing
export default function NotFound() {
  return (
    <div className='bg-cream flex min-h-svh flex-col'>
      {/* No celular, o cabeçalho tem 68px e o logo 28px, como nas outras telas */}
      <header className='mx-auto flex w-full max-w-6xl items-center px-4 py-6 max-md:py-5 sm:px-6 lg:px-8'>
        <Link href='/' className='w-fit'>
          <Logo className='[&_svg]:h-[2.125rem] max-md:[&_svg]:h-7' />
        </Link>
      </header>
      <main className='mx-auto flex w-full max-w-205 flex-1 flex-col items-center justify-center gap-11.5 px-4 py-16 text-center'>
        {/* O livro com a página arrancada e a foto descolada: a página que a pessoa procurava não está aqui.
            A foto sai do Figma com a sombra e o fundo creme da página. A caixa tem o tamanho do livro, e a sombra
            passa dela (21 de 788 de cada lado, 4 de 523 no alto e 96 embaixo), por isso a imagem fica posicionada
            por fora e o texto abaixo vem por cima dela */}
        <div className='relative aspect-788/523 w-full'>
          <Image
            src={livroRasgado}
            alt='Um livro de fotos aberto, com uma página arrancada e o lugar de uma foto vazio'
            priority
            sizes='(min-width: 52rem) 830px, 105vw'
            className='absolute top-[-0.765%] left-[-2.665%] w-[105.33%] max-w-none'
          />
        </div>
        <div className='relative flex max-w-136 flex-col gap-6'>
          <div>
            <p className='text-base'>Erro 404</p>
            <h1 className='font-heading text-display text-balance max-md:text-[1.625rem] max-md:leading-[1.25]'>Página não encontrada.</h1>
          </div>
          <p className='text-muted-foreground text-base text-pretty'>
            Talvez o endereço esteja diferente, ou esta página não esteja mais disponível para você. Confira se o
            endereço está certo ou peça o link de novo a quem te enviou.
          </p>
        </div>
        <Button render={<Link href='/' />} nativeButton={false} variant='honey' size='cta' className='relative'>
          Ir para o início
        </Button>
      </main>
    </div>
  )
}
