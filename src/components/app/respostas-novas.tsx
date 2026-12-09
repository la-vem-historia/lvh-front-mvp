'use client'

import { useEffect, useState } from 'react'

import Link from 'next/link'
import { ArrowRightIcon, MessageCircleHeartIcon } from 'lucide-react'

import { RESPOSTAS_CONVIDADOS_ID } from '@/components/app/respostas-convidados'

import { getCollaborators, getContributions } from '@/lib/lvh/api'
import type { Question } from '@/lib/lvh/types'

type Pendente = { id: string; name: string; question: Question }

// No Início: quem você convidou respondeu e a resposta espera você ler e decidir se entra no livro.
// Cada linha leva à pergunta, onde a resposta aparece abaixo da sua
const RespostasNovas = ({ questions }: { questions: Question[] }) => {
  const [pendentes, setPendentes] = useState<Pendente[]>([])

  useEffect(() => {
    Promise.all([getContributions(), getCollaborators()]).then(([contributions, collaborators]) =>
      setPendentes(
        contributions
          .filter(item => item.text.trim() && !item.approved && !item.revisionRequest)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          .flatMap(item => {
            const collaborator = collaborators.find(person => person.id === item.collaboratorId)
            const question = questions.find(entry => entry.id === item.questionId)

            return collaborator && question ? [{ id: item.id, name: collaborator.name, question }] : []
          })
      )
    )
  }, [questions])

  if (!pendentes.length) return null

  return (
    <section
      aria-label='Respostas de convidados'
      className='bg-olive/15 flex flex-col gap-3 rounded-2xl p-4 sm:py-4 sm:pr-4 sm:pl-6'
    >
      <div className='flex items-center gap-4'>
        <span className='bg-background text-moss flex size-10 shrink-0 items-center justify-center rounded-full'>
          <MessageCircleHeartIcon className='size-[1.125rem]' aria-hidden='true' />
        </span>
        <div className='flex flex-col'>
          <p className='text-base font-medium text-pretty'>
            {pendentes.length === 1 ? 'Uma lembrança nova para você ler' : `${pendentes.length} lembranças novas para você ler`}
          </p>
          <p className='text-muted-foreground text-sm text-pretty'>Leia e escolha o que entra no livro.</p>
        </div>
      </div>

      <ul className='flex flex-col sm:pl-14'>
        {pendentes.map(item => (
          <li key={item.id}>
            <Link
              href={`/app/pergunta/${item.question.id}#${RESPOSTAS_CONVIDADOS_ID}`}
              className='group hover:bg-background/60 flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors max-sm:-mx-1'
            >
              <span className='min-w-0 flex-1 text-pretty'>
                <strong className='font-medium'>{item.name}</strong> respondeu “{item.question.text}”
              </span>
              <ArrowRightIcon
                aria-hidden='true'
                className='text-muted-foreground group-hover:text-foreground size-4 shrink-0 transition-colors'
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default RespostasNovas
