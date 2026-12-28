'use client'

import { useEffect, useRef, useState } from 'react'

import Link from 'next/link'

import Logo from '@/components/shadcn-studio/logo'
import { eyebrowClassName, pageTitleClassName } from '@/components/app/page-heading'

import { getCollaboratorView, saveContribution } from '@/lib/lvh/api'
import type { CollaboratorView, Contribution, Question } from '@/lib/lvh/types'
import { medirUmaVez } from '@/lib/medir'
import { cn } from '@/lib/utils'

const SAVE_DELAY = 700

type Status = 'idle' | 'saving' | 'saved' | 'error'

const statusLabel: Record<Status, string> = {
  idle: '',
  saving: 'Salvando…',
  saved: 'Salvo',
  error: 'Não foi possível salvar'
}

// Uma pergunta para o convidado, com salvamento automático
const ContributionField = ({
  token,
  question,
  initial,
  ownerName
}: {
  token: string
  question: Question
  initial?: Contribution
  ownerName: string
}) => {
  const [text, setText] = useState(initial?.text ?? '')
  // Recado de quem convidou, pedindo para refazer. Some assim que a resposta muda
  const [revision, setRevision] = useState(initial?.revisionRequest)
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const update = (value: string) => {
    setText(value)
    setStatus('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      saveContribution(token, question.id, value)
        .then(saved => {
          setStatus('saved')
          setError(null)
          setRevision(saved.revisionRequest)
          // Conta uma contribuição por pergunta, na primeira vez que o texto salvo não está vazio
          if (value.trim()) medirUmaVez(`contribuicao:${question.id}`, 'contribuicao_enviada')
        })
        .catch((reason: Error) => {
          setStatus('error')
          setError(reason.message)
        })
    }, SAVE_DELAY)
  }

  return (
    <article className='border-border flex flex-col gap-4 border-t pt-8 max-md:pt-6'>
      <div className='flex items-start justify-between gap-6'>
        <h2 className={cn(pageTitleClassName, 'max-md:text-2xl')}>{question.text}</h2>
        <span role='status' className='text-muted-foreground shrink-0 pt-3 text-xs'>
          {statusLabel[status]}
        </span>
      </div>
      {revision && (
        <figure className='bg-honey/35 flex flex-col gap-2 rounded-2xl p-5'>
          <figcaption className='text-sm font-medium'>{ownerName} pediu para você refazer esta resposta</figcaption>
          <blockquote className='font-heading text-lg leading-relaxed whitespace-pre-line'>
            {revision.message}
          </blockquote>
        </figure>
      )}
      <textarea
        value={text}
        onChange={event => update(event.target.value)}
        aria-label={`Sua resposta para: ${question.text}`}
        placeholder='Escreva aqui a sua resposta. Não precisa ser perfeita.'
        className='placeholder:text-muted-foreground/70 field-sizing-content min-h-40 w-full resize-none bg-transparent text-lg leading-relaxed outline-none max-md:min-h-28 max-md:text-base'
      />
      {error && <p className='text-destructive text-sm'>{error}</p>}
    </article>
  )
}

// Página de quem foi convidado a responder: vê só as perguntas liberadas e as próprias respostas
const Colaborar = ({ token }: { token: string }) => {
  const [view, setView] = useState<CollaboratorView | null | undefined>(undefined)

  useEffect(() => {
    getCollaboratorView(token).then(setView)
  }, [token])

  return (
    <div className='flex min-h-svh flex-col'>
      <header>
        <div className='mx-auto flex h-20 max-w-3xl items-center justify-between px-4 max-md:h-17 sm:px-6'>
          <Link href='/'>
            <Logo className='[&_svg]:h-[2.125rem] max-md:[&_svg]:h-7' />
          </Link>
          {view && <span className='text-muted-foreground text-sm'>Respondendo como {view.collaborator.name}</span>}
        </div>
      </header>

      <main className='mx-auto flex w-full max-w-3xl flex-1 flex-col gap-12 px-4 py-12 max-md:gap-8 max-md:py-8 sm:px-6 lg:py-16'>
        {view === null && (
          <div className='flex flex-col gap-4'>
            <h1 className={pageTitleClassName}>Este convite não está disponível.</h1>
            <p className='text-muted-foreground text-base'>
              O link pode estar errado, ou quem convidou você removeu o seu acesso.
            </p>
          </div>
        )}

        {view && (
          <>
            <div className='flex flex-col gap-4'>
              <p className={eyebrowClassName}>Um convite de {view.ownerName}</p>
              <h1 className={pageTitleClassName}>Responda do seu jeito, sem pressa.</h1>
              <p className='text-muted-foreground max-w-xl text-base text-pretty'>
                {view.ownerName} está escrevendo um livro de histórias da família e quer a sua resposta para estas perguntas.{' '}
                {view.ownerName} lê primeiro e escolhe o que entra no livro. Você não vê as respostas de{' '}
                {view.ownerName}. Tudo é salvo sozinho.
              </p>
              {/* Aceite do convidado (Termos, seção 4). Não há botão de enviar: cada resposta se salva sozinha */}
              <p className='text-muted-foreground text-xs text-pretty'>
                Ao responder, você confirma que tem 18 anos ou mais e autoriza guardar a sua resposta para o livro de{' '}
                {view.ownerName}, inclusive sobre saúde e religião.{' '}
                <Link href='/termos' target='_blank' className='underline underline-offset-4'>
                  Termos
                </Link>{' '}
                e{' '}
                <Link href='/privacidade' target='_blank' className='underline underline-offset-4'>
                  Privacidade
                </Link>
                .
              </p>
            </div>

            {view.collaborator.message && (
              <figure className='bg-sand flex flex-col gap-3 rounded-2xl p-6 max-md:p-5'>
                <figcaption className='text-sm font-medium'>Mensagem de {view.ownerName}</figcaption>
                <blockquote className='font-heading text-lg leading-relaxed whitespace-pre-line'>
                  {view.collaborator.message}
                </blockquote>
              </figure>
            )}

            {view.questions.length ? (
              view.questions.map(question => (
                <ContributionField
                  key={question.id}
                  token={token}
                  question={question}
                  initial={view.contributions[question.id]}
                  ownerName={view.ownerName}
                />
              ))
            ) : (
              <p className='text-muted-foreground border-border border-t pt-8 text-base'>
                Não há perguntas liberadas para você no momento.
              </p>
            )}

            {/* Convite simulado: o link só abre no mesmo navegador de quem convidou */}
            <p className='text-muted-foreground border-border border-t pt-4 text-xs'>
              Protótipo: o link só abre no mesmo navegador de quem convidou.
            </p>
          </>
        )}
      </main>
    </div>
  )
}

export default Colaborar
