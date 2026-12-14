'use client'

import { useEffect, useState } from 'react'

import { PlusIcon, SearchIcon } from 'lucide-react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import FormularioContato from '@/components/contato/formulario-contato'
import { CONTACT_EMAIL } from '@/components/landing/perguntas-frequentes'
import { Trilha } from '@/components/perguntas/pagina'
import { assuntos } from '@/components/ajuda/perguntas-ajuda'

import { getCurrentUser } from '@/lib/lvh/api'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'
import { cn } from '@/lib/utils'

// Busca sem acento e sem diferença de maiúscula: "assinatura" acha "Assinatura", "codigo" acha "código"
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

// Quem chega logado (a Ajuda abre pelo menu do app) já encontra o nome e o e-mail no formulário
const useConta = () => {
  const [conta, setConta] = useState<{ nome: string; email: string } | null>(null)

  useEffect(() => {
    getCurrentUser()
      .then(user => user && setConta({ nome: user.name, email: user.email }))
      .catch(() => {})
  }, [])

  return conta
}

const Ajuda = () => {
  const [busca, setBusca] = useState('')
  const conta = useConta()

  const palavras = normalizar(busca).split(/\s+/).filter(Boolean)
  const buscando = palavras.length > 0

  // Na busca, fica só o que tem todas as palavras, na pergunta ou na resposta
  const encontrados = assuntos
    .map(assunto => ({
      ...assunto,
      perguntas: assunto.perguntas.filter(item => {
        const texto = normalizar(`${item.question} ${item.answer}`)

        return palavras.every(palavra => texto.includes(palavra))
      })
    }))
    .filter(assunto => assunto.perguntas.length > 0)

  return (
    <>
      <header className='mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-12 pb-10 max-md:text-center sm:px-6 lg:pt-20'>
        <Trilha itens={[{ nome: 'Início', href: '/' }, { nome: 'Ajuda' }]} />
        <h1 className='font-heading text-[2.25rem] leading-[1.1] font-semibold text-balance sm:text-5xl'>
          Como podemos ajudar?
        </h1>
        <p className='text-muted-foreground text-lg leading-relaxed text-pretty'>
          As dúvidas mais comuns sobre escrever, convidar a família, o livro e a assinatura. Não achou a sua? No fim da
          página tem um formulário para escrever para a gente.
        </p>

        <div className='relative'>
          <SearchIcon
            aria-hidden='true'
            className='text-muted-foreground pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2'
          />
          <Input
            type='search'
            value={busca}
            onChange={event => setBusca(event.target.value)}
            placeholder='Procure a sua dúvida'
            aria-label='Procure a sua dúvida'
            className='bg-background h-12 rounded-full pr-4 pl-12 text-base md:text-base'
          />
        </div>

        {/* Atalhos para cada assunto. Na busca eles somem: a lista já mostra só o que interessa */}
        {!buscando && (
          <nav aria-label='Assuntos' className='flex flex-wrap gap-2 max-md:justify-center'>
            {assuntos.map(assunto => (
              <a
                key={assunto.id}
                href={`#${assunto.id}`}
                className={cn(
                  'bg-sand hover:bg-stone rounded-full px-4 py-2 text-sm font-medium transition-colors',
                  alvoDeToqueClassName
                )}
              >
                {assunto.titulo}
              </a>
            ))}
          </nav>
        )}
      </header>

      <div className='mx-auto flex w-full max-w-3xl flex-col gap-12 px-4 pb-16 sm:px-6'>
        <p aria-live='polite' className='sr-only'>
          {buscando && `${encontrados.reduce((total, assunto) => total + assunto.perguntas.length, 0)} perguntas encontradas`}
        </p>

        {encontrados.map(assunto => (
          <section key={assunto.id} id={assunto.id} aria-labelledby={`${assunto.id}-titulo`} className='scroll-mt-28'>
            <h2 id={`${assunto.id}-titulo`} className='font-heading mb-2 text-2xl font-semibold max-md:text-center'>
              {assunto.titulo}
            </h2>
            {assunto.perguntas.map(item => (
              // Na busca, cada resposta já chega aberta: a chave muda e a pergunta nasce de novo, aberta
              <Collapsible
                key={`${item.question}${buscando ? ':busca' : ''}`}
                defaultOpen={buscando}
                className='border-foreground/20 border-t first:border-t-0'
              >
                <CollapsibleTrigger className='group hover:text-earth flex w-full cursor-pointer items-center justify-between gap-6 py-5 text-left transition-colors max-md:gap-3'>
                  <span className='font-heading text-lg sm:text-xl'>{item.question}</span>
                  <PlusIcon
                    aria-hidden='true'
                    className='size-5 shrink-0 transition-transform duration-300 group-data-[panel-open]:rotate-45'
                  />
                </CollapsibleTrigger>
                <CollapsibleContent
                  hiddenUntilFound
                  className='h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-300 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0'
                >
                  <p className='text-muted-foreground pb-5 text-base leading-relaxed text-pretty'>{item.answer}</p>
                </CollapsibleContent>
              </Collapsible>
            ))}
          </section>
        ))}

        {buscando && encontrados.length === 0 && (
          <p className='text-muted-foreground text-base text-pretty max-md:text-center'>
            Não achamos nada sobre “{busca.trim()}”. Escreva para a gente aqui embaixo, que respondemos no seu e-mail.
          </p>
        )}
      </div>

      <section
        id='fale-com-a-gente'
        aria-labelledby='fale-com-a-gente-titulo'
        className='mx-auto mb-24 w-full max-w-3xl scroll-mt-28 px-4 sm:px-6'
      >
        <div className='bg-sand flex flex-col gap-6 rounded-2xl p-6 sm:p-10'>
          <div className='flex flex-col gap-2 max-md:text-center'>
            <h2 id='fale-com-a-gente-titulo' className='font-heading text-2xl font-semibold sm:text-3xl'>
              Não achou o que procurava?
            </h2>
            <p className='text-muted-foreground text-base text-pretty'>
              Escreva para a gente e respondemos no seu e-mail. Se preferir, mande para{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className='text-foreground underline underline-offset-4'>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
          </div>
          {/* A chave muda quando a conta chega do navegador, para o formulário nascer já preenchido */}
          <FormularioContato key={conta?.email ?? 'anonimo'} origem='ajuda' nome={conta?.nome} email={conta?.email} />
        </div>
      </section>
    </>
  )
}

export default Ajuda
