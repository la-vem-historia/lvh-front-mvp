import type { ReactNode } from 'react'

import Link from 'next/link'

import { pageTitleClassName } from '@/components/app/page-heading'
import { PaginaPerguntas } from '@/components/perguntas/pagina'

import { EMPRESA, LEGAL_DRAFT } from '@/lib/legal'
import type { TextoLegal } from '@/lib/legal-texto'

// Negrito, itálico, o e-mail de contato como link e, no rascunho, os marcadores de pendência em amarelo
const TOKEN = /(\*\*[^*]+\*\*|\*[^*]+\*|\[(?:CONFIRMAR|ADVOGADO)[^\]]*\]|ola@lavemhistoria\.com\.br)/g

const Texto = ({ children }: { children: string }) => (
  <>
    {children.split(TOKEN).map((parte, index): ReactNode => {
      if (parte.startsWith('**')) return <strong key={index}>{parte.slice(2, -2)}</strong>
      if (parte.startsWith('*')) return <em key={index}>{parte.slice(1, -1)}</em>
      if (parte === EMPRESA.email)
        return (
          <a key={index} href={`mailto:${EMPRESA.email}`} className='underline underline-offset-4'>
            {parte}
          </a>
        )
      if (/^\[(CONFIRMAR|ADVOGADO)/.test(parte))
        return (
          <mark key={index} className='bg-honey text-foreground rounded px-1 py-0.5 text-sm font-medium'>
            {parte}
          </mark>
        )

      return parte
    })}
  </>
)

type PaginaLegalProps = {
  titulo: string
  texto: TextoLegal
  // A outra página legal, sugerida no fim
  outra: { titulo: string; href: string }
}

// Termos de Uso e Política de Privacidade: título, data, índice e as seções numeradas.
// No celular o índice vem antes do texto; a partir do lg ele fica fixo na lateral
const PaginaLegal = ({ titulo, texto, outra }: PaginaLegalProps) => (
  <PaginaPerguntas>
    <div className='mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 lg:px-8 lg:py-16'>
      {LEGAL_DRAFT && (
        <div role='note' className='bg-honey/35 flex flex-col gap-1 rounded-2xl p-5 text-base'>
          <p className='font-medium'>Rascunho em revisão</p>
          <p className='text-muted-foreground text-pretty'>
            Este texto ainda passa por revisão jurídica e pode mudar. Os trechos em amarelo são pontos que ainda estamos
            confirmando.
          </p>
        </div>
      )}

      <header className='flex flex-col gap-3'>
        <h1 className={pageTitleClassName}>{titulo}</h1>
        {texto.atualizadoEm && (
          <p className='text-muted-foreground text-sm'>
            Última atualização: <Texto>{texto.atualizadoEm}</Texto>
          </p>
        )}
      </header>

      <div className='grid gap-10 lg:grid-cols-[16rem_1fr] lg:gap-16'>
        <nav aria-label='Nesta página' className='lg:sticky lg:top-28 lg:self-start'>
          <p className='mb-3 text-sm font-medium uppercase'>Nesta página</p>
          <ol className='border-border flex flex-col gap-2 border-l pl-4 text-sm'>
            {texto.secoes.map(secao => (
              <li key={secao.id}>
                <a href={`#${secao.id}`} className='text-muted-foreground hover:text-foreground transition-colors'>
                  {secao.titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className='flex max-w-2xl flex-col gap-12'>
          {texto.secoes.map(secao => (
            <section key={secao.id} id={secao.id} className='flex scroll-mt-28 flex-col gap-4'>
              <h2 className='font-heading text-2xl text-balance'>{secao.titulo}</h2>
              {secao.blocos.map((bloco, index) =>
                bloco.tipo === 'lista' ? (
                  <ul key={index} className='flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed'>
                    {bloco.itens.map(item => (
                      <li key={item} className='text-pretty'>
                        <Texto>{item}</Texto>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p key={index} className='text-base leading-relaxed text-pretty'>
                    <Texto>{bloco.texto}</Texto>
                  </p>
                )
              )}
            </section>
          ))}

          <p className='border-border text-muted-foreground border-t pt-8 text-base'>
            Veja também:{' '}
            <Link href={outra.href} className='text-foreground underline underline-offset-4'>
              {outra.titulo}
            </Link>
            .
          </p>
        </article>
      </div>
    </div>
  </PaginaPerguntas>
)

export default PaginaLegal
