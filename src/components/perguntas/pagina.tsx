import type { ReactNode } from 'react'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import Header from '@/components/shadcn-studio/blocks/hero-section-29/header'
import type { Navigation } from '@/components/shadcn-studio/blocks/hero-navigation-02'
import Rodape from '@/components/landing/rodape'

import type { Pessoa } from '@/lib/lvh/perguntas-publicas'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'
import { cn } from '@/lib/utils'

// Fora da home, o menu leva de volta para as seções da landing
const navigationData: Navigation[] = [
  { title: 'Como funciona', href: '/#como-funciona' },
  { title: 'O livro', href: '/#o-livro' },
  { title: 'Planos', href: '/#planos' },
  { title: 'Presente', href: '/#presente' },
  { title: 'Perguntas', href: '/perguntas' }
]

// Moldura das páginas de perguntas: o mesmo cabeçalho e rodapé da landing
export const PaginaPerguntas = ({ children }: { children: ReactNode }) => (
  <div className='bg-cream flex min-h-svh flex-col'>
    <Header navigationData={navigationData} />
    <main className='mt-20 flex flex-1 flex-col'>{children}</main>
    <Rodape />
  </div>
)

// Trilha de navegação no topo (o Google também a usa, via JSON-LD)
export const Trilha = ({ itens }: { itens: { nome: string; href?: string }[] }) => (
  <nav aria-label='Você está em' className='text-muted-foreground text-sm'>
    <ol className='flex flex-wrap items-center gap-x-2 gap-y-1 max-md:justify-center'>
      {itens.map((item, index) => (
        <li key={item.nome} className='flex items-center gap-2'>
          {index > 0 && <span aria-hidden='true'>/</span>}
          {item.href ? (
            <Link
              href={item.href}
              className={cn('hover:text-foreground underline-offset-4 transition-colors hover:underline', alvoDeToqueClassName)}
            >
              {item.nome}
            </Link>
          ) : (
            <span aria-current='page' className='text-foreground'>
              {item.nome}
            </span>
          )}
        </li>
      ))}
    </ol>
  </nav>
)

// O convite: quem chega querendo uma lista de perguntas descobre que a pessoa pode responder no
// Lá Vem História e virar livro. O botão principal é o presente, porque quem busca é quase sempre
// o filho ou o neto, não quem vai escrever
export const Convite = ({ pessoa }: { pessoa?: Pessoa }) => {
  const quem = pessoa?.quem ?? 'a pessoa'
  const dela = pessoa?.dela ?? 'dela'

  return (
    <aside className='bg-moss text-cream flex flex-col gap-6 rounded-2xl p-8 max-md:items-center max-md:p-6 max-md:text-center sm:p-10'>
      <p className='text-sm font-medium uppercase opacity-80'>Lá Vem História</p>
      <h2 className='font-heading text-display text-balance max-md:text-[1.625rem] max-md:leading-[1.25]'>Em vez de anotar num caderno, deixe a história virar livro.</h2>
      <p className='max-w-2xl text-base leading-relaxed text-pretty opacity-90'>
        No Lá Vem História, {quem} recebe uma pergunta por semana e responde do jeito {dela}: escrevendo, ditando ou
        gravando a própria voz, com fotos antigas ao lado. As respostas viram um livro para a família ler no celular, no
        Kindle ou impresso, com a voz {dela} tocando nas páginas.
      </p>
      <div className='flex flex-col gap-3 sm:flex-row'>
        <Button render={<Link href='/presente?meses=6' />} nativeButton={false} variant='honey' size='cta'>
          Dar de presente
        </Button>
        <Button
          render={<Link href='/#como-funciona' />}
          nativeButton={false}
          variant='outline'
          size='cta'
          className='border-cream text-cream hover:text-cream bg-transparent hover:bg-white/10'
        >
          Ver como funciona
        </Button>
      </div>
    </aside>
  )
}
