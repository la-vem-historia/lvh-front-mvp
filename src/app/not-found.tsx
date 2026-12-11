import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import Logo from '@/components/shadcn-studio/logo'

import livroRasgado from '@/assets/nao-encontrada/livro-rasgado.webp'

export const metadata: Metadata = {
  title: 'Página não encontrada | Lá Vem História'
}

// Página de endereço que não existe: em português, com caminho de volta para a landing e o presente
export default function NotFound() {
  return (
    <div className='bg-cream flex min-h-svh flex-col'>
      <header className='mx-auto flex w-full max-w-6xl items-center px-4 py-6 sm:px-6 lg:px-8'>
        <Link href='/' className='w-fit'>
          <Logo className='[&_svg]:h-[2.125rem]' />
        </Link>
      </header>
      <main className='mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 pb-24 text-center'>
        {/* O livro com a página arrancada e a foto descolada: a página que a pessoa procurava não está aqui.
            O alto e o pé da foto somem num degradê, para a sombra não deixar uma borda reta no fundo */}
        <Image
          src={livroRasgado}
          alt='Um livro de fotos aberto, com uma página arrancada e o lugar de uma foto vazio'
          priority
          sizes='(min-width: 640px) 32rem, 100vw'
          className='w-full max-w-lg [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]'
        />
        <p className='text-sm font-medium uppercase'>Erro 404</p>
        <h1 className='font-heading text-display text-balance'>Essa página não está aqui.</h1>
        <p className='text-muted-foreground text-base text-pretty'>
          O endereço pode ter mudado ou ter sido digitado com algum erro. As histórias continuam no lugar de sempre.
        </p>
        <div className='flex flex-col gap-3 sm:flex-row'>
          <Button render={<Link href='/' />} nativeButton={false} variant='honey' size='cta'>
            Ir para o início
          </Button>
          <Button render={<Link href='/presente' />} nativeButton={false} variant='outline' size='cta'>
            Dar de presente
          </Button>
        </div>
      </main>
    </div>
  )
}
