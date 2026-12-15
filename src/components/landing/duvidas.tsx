'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'

import { ArrowRightIcon, CircleCheckIcon, PlusIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MotionPreset } from '@/components/ui/motion-preset'
import { Textarea } from '@/components/ui/textarea'
import { WordsReveal } from '@/components/landing/motion'
import { CONTACT_EMAIL, questions } from '@/components/landing/perguntas-frequentes'
import { overlayDescriptionClassName, overlayTitleClassName } from '@/components/app/page-heading'

import { medir } from '@/lib/medir'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'
import { cn } from '@/lib/utils'

const reveal = {
  fade: true,
  slide: { direction: 'down' as const, offset: 24 },
  transition: { duration: 0.6, ease: 'easeOut' as const }
}

// Formulário de dúvidas: guarda a mensagem em /api/contato, e a equipe responde por e-mail
const Contato = () => {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const data = Object.fromEntries(new FormData(event.currentTarget))

    setStatus('sending')
    setError(null)

    try {
      const response = await fetch('/api/contato', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const body = await response.json().catch(() => null)

        throw new Error(body?.error ?? 'Não conseguimos enviar agora.')
      }

      setStatus('sent')
      medir('generate_lead', { origem: 'duvidas' })
    } catch (reason) {
      setError((reason as Error).message)
      setStatus('error')
    }
  }

  if (status === 'sent') {
    return (
      <div role='status' className='flex items-start gap-3'>
        <CircleCheckIcon aria-hidden='true' className='fill-moss text-cream mt-0.5 size-6 shrink-0' />
        <div className='flex flex-col gap-1'>
          <p className='font-heading text-xl'>Recebemos a sua dúvida.</p>
          <p className='text-muted-foreground text-sm text-pretty'>
            Vamos responder no e-mail que você deixou. Obrigado por escrever.
          </p>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className='flex flex-col gap-4'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='flex flex-col gap-2'>
          <Label htmlFor='contato-nome'>Nome</Label>
          <Input id='contato-nome' name='name' autoComplete='name' maxLength={120} required />
        </div>
        <div className='flex flex-col gap-2'>
          <Label htmlFor='contato-email'>E-mail</Label>
          <Input id='contato-email' name='email' type='email' autoComplete='email' maxLength={254} required />
        </div>
      </div>
      <div className='flex flex-col gap-2'>
        <Label htmlFor='contato-mensagem'>Sua dúvida</Label>
        <Textarea id='contato-mensagem' name='message' required minLength={5} maxLength={4000} rows={4} />
      </div>
      {/* Isca para robôs: fica escondida e quem preenche é descartado em silêncio */}
      <input type='text' name='site' tabIndex={-1} autoComplete='off' aria-hidden='true' className='hidden' />
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
      <Button type='submit' variant='honey' size='cta' disabled={status === 'sending'} className='w-full sm:w-fit'>
        {status === 'sending' ? 'Enviando…' : 'Enviar dúvida'}
      </Button>
    </form>
  )
}

// As mesmas perguntas e respostas em dados estruturados, para os buscadores entenderem o FAQ
const faqJsonLd = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: questions.map(item => ({
    '@type': 'Question',
    name: item.question,
    acceptedAnswer: { '@type': 'Answer', text: item.answer }
  }))
}).replace(/</g, '\\u003c')

const Duvidas = () => {
  // O formulário só aparece num modal, depois das perguntas: assim quem tem dúvida lê as respostas antes
  const [contactOpen, setContactOpen] = useState(false)

  return (
    <section id='duvidas' className='bg-paper scroll-mt-24'>
      <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      <div className='mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 py-24 max-md:gap-10 max-md:py-12 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-16 lg:py-32'>
        <MotionPreset {...reveal} className='flex flex-col gap-4 max-md:text-center lg:sticky lg:top-28 lg:col-span-5 lg:self-start'>
          <p className='text-sm font-medium uppercase'>Dúvidas frequentes</p>
          <WordsReveal
            as='h2'
            text='Perguntas que a gente sempre ouve.'
            className='font-heading text-display text-balance max-md:text-[1.625rem] max-md:leading-[1.25]'
          />
          <p className='text-muted-foreground text-base text-pretty'>
            Reunimos o que mais perguntam antes de começar o livro para os filhos ou netos.
          </p>
        </MotionPreset>

        {/* Lista de perguntas: cada uma abre e fecha sozinha, e o + vira × quando está aberta */}
        <MotionPreset {...reveal} delay={0.1} className='flex flex-col lg:col-span-7 lg:col-start-6'>
          {questions.map(item => (
            <Collapsible key={item.question} className='border-foreground border-t'>
              <CollapsibleTrigger className='group hover:text-earth flex w-full cursor-pointer items-center justify-between gap-6 py-6 text-left transition-colors max-md:gap-3 max-md:text-center'>
                {/* No celular a pergunta fica centralizada: um espaço do tamanho do + à esquerda equilibra o ícone */}
                <span aria-hidden='true' className='size-5 shrink-0 md:hidden' />
                <span className='font-heading text-xl max-md:flex-1 sm:text-2xl'>{item.question}</span>
                <PlusIcon
                  aria-hidden='true'
                  className='size-5 shrink-0 transition-transform duration-300 group-data-[panel-open]:rotate-45'
                />
              </CollapsibleTrigger>
              {/* hiddenUntilFound: a resposta fechada fica no HTML, para o Google e para a busca do navegador */}
              <CollapsibleContent hiddenUntilFound className='h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-300 ease-out data-[ending-style]:h-0 data-[starting-style]:h-0'>
                <p className='text-muted-foreground max-w-2xl pb-6 text-base leading-relaxed text-pretty max-md:text-center'>
                  {item.answer}
                </p>
              </CollapsibleContent>
            </Collapsible>
          ))}

          {/* Link discreto depois da última pergunta: abre o formulário de contato */}
          <div className='border-foreground border-t pt-6 max-md:flex max-md:justify-center'>
            <button
              type='button'
              onClick={() => setContactOpen(true)}
              className={cn(
                'group text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-2 text-base transition-colors',
                alvoDeToqueClassName
              )}
            >
              Ainda com dúvida?
              <span className='text-foreground underline underline-offset-4'>Fale com a gente</span>
              <ArrowRightIcon
                aria-hidden='true'
                className='size-4 transition-transform duration-200 group-hover:translate-x-0.5'
              />
            </button>
          </div>
        </MotionPreset>
      </div>

      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent className='bg-cream flex max-h-[calc(100svh-2rem)] flex-col gap-6 overflow-y-auto rounded-2xl p-6 sm:max-w-lg sm:p-8'>
          <div className='flex flex-col gap-2 pr-8'>
            <DialogTitle className={overlayTitleClassName}>Ainda com dúvida?</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              Escreva para a gente e respondemos no seu e-mail. Se preferir, mande para{' '}
              <a href={`mailto:${CONTACT_EMAIL}`} className='text-foreground underline underline-offset-4'>
                {CONTACT_EMAIL}
              </a>
              .
            </DialogDescription>
          </div>
          <Contato />
        </DialogContent>
      </Dialog>
    </section>
  )
}

export default Duvidas
