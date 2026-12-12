import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { Convite, PaginaPerguntas, Trilha } from '@/components/perguntas/pagina'

import { PESSOAS, capitulosPara, mostradasPara, pessoaPorSlug, totalPara } from '@/lib/lvh/perguntas-publicas'
import { JsonLd, SITE } from '@/lib/seo'

// Uma página por pessoa (mãe, pai, avó, avô), geradas no build a partir do banco de perguntas
export const dynamicParams = false

export function generateStaticParams() {
  return PESSOAS.map(pessoa => ({ pessoa: pessoa.slug }))
}

export async function generateMetadata({ params }: PageProps<'/perguntas/[pessoa]'>): Promise<Metadata> {
  const pessoa = pessoaPorSlug((await params).pessoa)

  if (!pessoa) return {}

  const titulo = `${mostradasPara(pessoa.role)} perguntas para fazer ${pessoa.para} sobre a vida ${pessoa.dela}`

  return {
    title: `${titulo} | Lá Vem História`,
    description: `Perguntas sobre a infância, os amores, o trabalho e a família, na ordem de uma vida, para ${pessoa.quem} contar as histórias ${pessoa.dela}. Use numa conversa ou transforme as respostas num livro com fotos e a voz ${pessoa.dela}.`,
    alternates: { canonical: `/perguntas/${pessoa.slug}` },
    openGraph: { title: titulo, url: `/perguntas/${pessoa.slug}` }
  }
}

// Dicas curtas de como fazer as perguntas: dão contexto à lista e ajudam quem vai conversar ao vivo
const dicas = (dela: string) => [
  {
    titulo: 'Uma pergunta de cada vez',
    texto: `Lembranças puxam lembranças. Uma pergunta bem respondida rende mais do que dez apressadas, e o tempo ${dela} merece respeito.`
  },
  {
    titulo: 'Deixe a resposta ir longe',
    texto: 'Se a conversa desviar para outra história, vá junto. Muitas vezes a melhor lembrança está no desvio.'
  },
  {
    titulo: 'Guarde a voz, não só o texto',
    texto: `Grave a resposta. Daqui a alguns anos, ouvir a voz ${dela} contando vai valer mais do que qualquer anotação.`
  }
]

export default async function PerguntasPessoaPage({ params }: PageProps<'/perguntas/[pessoa]'>) {
  const pessoa = pessoaPorSlug((await params).pessoa)

  if (!pessoa) notFound()

  const capitulos = capitulosPara(pessoa.role)
  const mostradas = mostradasPara(pessoa.role)
  const total = totalPara(pessoa.role)
  const outras = PESSOAS.filter(outra => outra.slug !== pessoa.slug)
  const url = `${SITE}/perguntas/${pessoa.slug}`
  const titulo = `Perguntas para fazer ${pessoa.para}`

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Perguntas', item: `${SITE}/perguntas` },
      { '@type': 'ListItem', position: 3, name: titulo, item: url }
    ]
  }

  // O convite entra no meio da lista, depois do terceiro capítulo, e de novo no fim
  const meio = Math.min(3, capitulos.length)

  const renderCapitulo = (capitulo: (typeof capitulos)[number], index: number) => {
    const restantes = capitulo.total - capitulo.perguntas.length

    return (
      <section key={capitulo.id} id={capitulo.id} aria-labelledby={`${capitulo.id}-titulo`} className='scroll-mt-28'>
        <p className='text-muted-foreground text-sm font-medium uppercase'>Capítulo {index + 1}</p>
        <h2 id={`${capitulo.id}-titulo`} className='font-heading mt-2 text-2xl text-balance max-sm:text-xl sm:text-3xl'>
          {capitulo.titulo}
        </h2>
        <ol className='mt-6 flex flex-col'>
          {capitulo.perguntas.map(pergunta => (
            <li key={pergunta} className='border-stone border-t py-4 text-lg leading-snug text-pretty max-md:py-3 max-md:text-base'>
              {pergunta}
            </li>
          ))}
        </ol>
        {restantes > 0 && (
          <p className='text-muted-foreground border-stone border-t pt-4 text-sm'>
            E mais {restantes} {restantes === 1 ? 'pergunta' : 'perguntas'} neste capítulo, no Lá Vem História.
          </p>
        )}
      </section>
    )
  }

  return (
    <PaginaPerguntas>
      <JsonLd data={jsonLd} />

      <header className='mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-12 pb-10 max-md:pt-8 max-md:text-center sm:px-6 lg:pt-20'>
        <Trilha itens={[{ nome: 'Início', href: '/' }, { nome: 'Perguntas', href: '/perguntas' }, { nome: pessoa.rotulo }]} />
        <h1 className='font-heading text-[2.25rem] leading-[1.1] font-semibold text-balance max-sm:text-[1.75rem] sm:text-5xl'>{titulo}</h1>
        <p className='text-muted-foreground text-lg leading-relaxed text-pretty max-md:text-base'>
          Ninguém conta a história {pessoa.de} como {pessoa.ela}. Separamos {mostradas} perguntas, na ordem de uma vida,
          para puxar as lembranças que {pessoa.ela} talvez nunca tenha contado: de onde veio a família, a infância, os
          amores, o trabalho e o que {pessoa.ela} quer deixar dito. No Lá Vem História são {total}.
        </p>

        {/* Atalhos para os capítulos */}
        <nav aria-label='Capítulos'>
          <ul className='flex flex-wrap gap-2 max-md:justify-center'>
            {capitulos.map(capitulo => (
              <li key={capitulo.id}>
                <a
                  href={`#${capitulo.id}`}
                  className='border-stone hover:border-foreground inline-block rounded-full border px-3 py-1.5 text-sm transition-colors'
                >
                  {capitulo.titulo}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className='mx-auto flex w-full max-w-3xl flex-col gap-16 px-4 pb-24 max-md:gap-12 max-md:pb-16 sm:px-6'>
        {capitulos.slice(0, meio).map((capitulo, index) => renderCapitulo(capitulo, index))}

        <Convite pessoa={pessoa} />

        {capitulos.slice(meio).map((capitulo, index) => renderCapitulo(capitulo, index + meio))}

        <section aria-labelledby='dicas-titulo' className='bg-paper rounded-2xl p-8 max-md:p-6'>
          <h2 id='dicas-titulo' className='font-heading text-2xl max-sm:text-xl sm:text-3xl'>
            Como fazer essas perguntas
          </h2>
          <ul className='mt-6 grid gap-6 sm:grid-cols-3'>
            {dicas(pessoa.dela).map(dica => (
              <li key={dica.titulo} className='flex flex-col gap-2'>
                <h3 className='font-heading text-lg'>{dica.titulo}</h3>
                <p className='text-muted-foreground text-sm leading-relaxed text-pretty'>{dica.texto}</p>
              </li>
            ))}
          </ul>
        </section>

        <Convite pessoa={pessoa} />

        <nav aria-labelledby='outras-titulo' className='flex flex-col gap-4 max-md:items-center max-md:text-center'>
          <h2 id='outras-titulo' className='font-heading text-xl'>
            Perguntas para outras pessoas da família
          </h2>
          <ul className='flex flex-wrap gap-x-6 gap-y-2 max-md:justify-center'>
            {outras.map(outra => (
              <li key={outra.slug}>
                <Link href={`/perguntas/${outra.slug}`} className='hover:text-earth underline underline-offset-4 transition-colors'>
                  Perguntas para fazer {outra.para}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </PaginaPerguntas>
  )
}
