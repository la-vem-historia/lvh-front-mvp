import type { Metadata } from 'next'
import Link from 'next/link'

import { Button } from '@/components/ui/button'
import Logo from '@/components/shadcn-studio/logo'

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
