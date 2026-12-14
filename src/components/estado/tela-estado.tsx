import type { ReactNode } from 'react'

import Link from 'next/link'

import Logo from '@/components/shadcn-studio/logo'

// Tela inteira de aviso (carregando ou erro), no mesmo visual da página não encontrada
export function TelaEstado({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className='bg-cream flex min-h-svh flex-col'>
      <header className='mx-auto flex w-full max-w-6xl items-center px-4 py-6 sm:px-6 lg:px-8'>
        <Link href='/' className='w-fit'>
          <Logo className='[&_svg]:h-[2.125rem]' />
        </Link>
      </header>
      <main className='mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 pb-24 text-center'>
        <h1 className='font-heading text-display text-balance max-md:text-[1.625rem] max-md:leading-[1.25]'>{titulo}</h1>
        {texto && <p className='text-muted-foreground text-base text-pretty'>{texto}</p>}
        {children}
      </main>
    </div>
  )
}
