import type { Metadata } from 'next'
import Link from 'next/link'

import { ArrowRightIcon } from 'lucide-react'

import { Convite, PaginaPerguntas, Trilha } from '@/components/perguntas/pagina'

import { PESSOAS, capitulosPara, mostradasPara } from '@/lib/lvh/perguntas-publicas'
import { JsonLd, SITE } from '@/lib/seo'

const titulo = 'Perguntas para fazer aos seus pais e avós'

export const metadata: Metadata = {
  title: `${titulo}, sobre a vida deles | Lá Vem História`,
  description:
    'Perguntas para a sua mãe, o seu pai, a sua avó e o seu avô contarem a história deles: a infância, os amores, o trabalho e o que querem deixar dito. Use numa conversa ou transforme as respostas num livro.',
  alternates: { canonical: '/perguntas' },
  openGraph: { title: titulo, url: '/perguntas' }
}

// [capítulo, posição da pergunta] dos exemplos de cada cartão
const EXEMPLOS: [string, number][] = [
  ['infancia', 3],
  ['virar-mae', 0],
  ['recados', 1]
]

export default function PerguntasPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Perguntas', item: `${SITE}/perguntas` }
    ]
  }

  return (
    <PaginaPerguntas>
      <JsonLd data={jsonLd} />

      <header className='mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-12 pb-12 max-md:pt-8 max-md:pb-10 max-md:text-center sm:px-6 lg:pt-20'>
        <Trilha itens={[{ nome: 'Início', href: '/' }, { nome: 'Perguntas' }]} />
        <h1 className='font-heading text-[2.25rem] leading-[1.1] font-semibold text-balance max-sm:text-[1.75rem] sm:text-5xl'>{titulo}</h1>
        <p className='text-muted-foreground text-lg leading-relaxed text-pretty max-md:text-base'>
          Tem histórias que só os seus pais e avós sabem, e quase sempre falta a pergunta certa para elas aparecerem.
          Escolha para quem você quer perguntar: as perguntas seguem a ordem de uma vida, de onde veio a família até o que
          cada um quer deixar dito.
        </p>
      </header>

      <div className='mx-auto flex w-full max-w-5xl flex-col gap-16 px-4 pb-24 max-md:gap-12 max-md:pb-16 sm:px-6'>
        <ul className='grid gap-4 sm:grid-cols-2'>
          {PESSOAS.map(pessoa => {
            // Três perguntas de capítulos diferentes dão uma ideia do tom. A do meio muda com a pessoa
            // (virar mãe, pai, avó ou avô), para os quatro cartões não ficarem iguais
            const capitulos = capitulosPara(pessoa.role)
            const exemplos = EXEMPLOS.map(
              ([id, indice]) => capitulos.find(capitulo => capitulo.id === id)?.perguntas[indice]
            ).filter((pergunta): pergunta is string => Boolean(pergunta))

            return (
              <li key={pessoa.slug}>
                <Link
                  href={`/perguntas/${pessoa.slug}`}
                  className='bg-paper hover:border-foreground group flex h-full flex-col gap-4 rounded-2xl border border-transparent p-6 transition-colors sm:p-8'
                >
                  <h2 className='font-heading text-2xl max-md:text-xl'>Perguntas para fazer {pessoa.para}</h2>
                  <ul className='text-muted-foreground flex flex-col gap-2 text-base'>
                    {exemplos.map(exemplo => (
                      <li key={exemplo}>“{exemplo}”</li>
                    ))}
                  </ul>
                  <span className='mt-auto flex items-center gap-2 text-sm font-medium'>
                    Ver as {mostradasPara(pessoa.role)} perguntas
                    <ArrowRightIcon aria-hidden='true' className='size-4 transition-transform group-hover:translate-x-0.5' />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        <div className='mx-auto w-full max-w-3xl'>
          <Convite />
        </div>
      </div>
    </PaginaPerguntas>
  )
}
