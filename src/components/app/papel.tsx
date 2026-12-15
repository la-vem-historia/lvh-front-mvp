'use client'

import { useId, useState } from 'react'

import { useUpdateUser, useUser } from '@/components/app/session'

import { DEFAULT_PAPER, PAPER_COLORS, PAPER_TYPES, paperStyle } from '@/lib/lvh/paper'
import type { Paper, PaperColor, PaperType } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

const COLORS = Object.keys(PAPER_COLORS) as PaperColor[]
const TYPES = Object.keys(PAPER_TYPES) as PaperType[]

export const paperLabel = (paper: Paper) => `${PAPER_COLORS[paper.color].label}, ${PAPER_TYPES[paper.type].label}`

// Escolha de papel: a cor em pastilhas redondas e o tipo em amostras maiores, as duas já com a textura.
// A amostra de cada tipo aparece na cor escolhida, para ver o papel como ele vai ficar
export const PaperPicker = ({
  value,
  onChange,
  colorLabel = 'Cor'
}: {
  value: Paper
  onChange: (paper: Paper) => void
  // O rótulo das cores muda conforme o lugar: no livro são as páginas, nas Configurações é o cartão
  colorLabel?: string
}) => {
  const id = useId()

  return (
    <div className='flex flex-col gap-6'>
      <div role='group' aria-labelledby={`${id}-cor`} className='flex flex-col gap-3'>
        <span id={`${id}-cor`} className='text-sm font-medium'>
          {colorLabel}
        </span>
        <div className='flex flex-wrap gap-5'>
          {COLORS.map(color => (
            <button
              key={color}
              type='button'
              aria-pressed={value.color === color}
              onClick={() => onChange({ ...value, color })}
              className='flex cursor-pointer flex-col items-center gap-2 text-xs outline-none'
            >
              <span
                className={cn(
                  'ring-offset-background size-12 rounded-full shadow-[0_3px_6px_-2px_rgb(60_45_30/0.35),inset_0_-2px_3px_rgb(60_45_30/0.1),inset_0_2px_2px_rgb(255_255_255/0.7)] ring-offset-3 transition-shadow',
                  value.color === color ? 'ring-foreground ring-2' : 'ring-border hover:ring-2'
                )}
                style={paperStyle({ ...value, color })}
              />
              <span className={value.color === color ? 'font-medium' : 'text-muted-foreground'}>
                {PAPER_COLORS[color].label}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div role='group' aria-labelledby={`${id}-tipo`} className='flex flex-col gap-3'>
        <span id={`${id}-tipo`} className='text-sm font-medium'>
          Tipo de papel
        </span>
        <div className='grid grid-cols-2 gap-3'>
          {TYPES.map(type => (
            <button
              key={type}
              type='button'
              aria-pressed={value.type === type}
              onClick={() => onChange({ ...value, type })}
              className='flex cursor-pointer flex-col gap-2 text-left outline-none'
            >
              <span
                className={cn(
                  'ring-offset-background h-20 rounded-xl shadow-[0_10px_18px_-14px_rgb(60_45_30/0.5)] ring-offset-3 transition-shadow',
                  value.type === type ? 'ring-foreground ring-2' : 'ring-border hover:ring-2'
                )}
                style={paperStyle({ ...value, type })}
              />
              <span className={cn('text-sm', value.type === type ? 'font-medium' : 'text-muted-foreground')}>
                {PAPER_TYPES[type].label}
              </span>
              <span className='text-muted-foreground text-xs text-pretty'>{PAPER_TYPES[type].hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// Papel do cartão de resposta. Por padrão segue o papel do livro, para quem escreve ver a resposta
// no papel em que ela vai ficar; escolher outro desliga o "igual ao livro"
export const AnswerPaperSettings = () => {
  const user = useUser()
  const updateUser = useUpdateUser()
  const [error, setError] = useState<string | null>(null)
  const labelId = useId()
  const bookPaper = user.paper ?? DEFAULT_PAPER
  const followsBook = !user.answerPaper
  const current = user.answerPaper ?? bookPaper

  const save = (answerPaper?: Paper) => {
    setError(null)
    updateUser({ answerPaper }).catch((reason: Error) => setError(reason.message))
  }

  return (
    <div className='flex flex-col gap-6'>
      {/* Amostra do cartão, com a mesma letra da resposta, para ver o papel escolhido ao vivo */}
      <div
        aria-hidden='true'
        className='rounded-2xl px-5 py-4 font-(family-name:--font-fell) text-lg leading-relaxed shadow-[0_18px_30px_-22px_rgb(60_45_30/0.45)]'
        style={paperStyle(current)}
      >
        Meu avô dançava mal, mas tinha o sorriso mais bonito do salão.
      </div>

      <div className='flex items-center justify-between gap-4'>
        <span id={labelId} className='flex flex-col gap-0.5'>
          <span className='text-base font-medium max-md:text-sm'>Igual ao papel do livro</span>
          <span className='text-muted-foreground text-sm'>{paperLabel(bookPaper)}</span>
        </span>
        <button
          type='button'
          role='switch'
          aria-checked={followsBook}
          aria-labelledby={labelId}
          onClick={() => save(followsBook ? bookPaper : undefined)}
          className={cn(
            'focus-visible:ring-ring/50 relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors outline-none focus-visible:ring-3',
            alvoDeToqueClassName,
            followsBook ? 'bg-moss' : 'bg-stone'
          )}
        >
          <span
            className={cn(
              'bg-cream size-5 rounded-full shadow-sm transition-transform duration-200',
              followsBook ? 'translate-x-6' : 'translate-x-1'
            )}
          />
        </button>
      </div>

      <PaperPicker value={current} onChange={paper => save(paper)} />

      {error && <p className='text-destructive text-sm'>{error}</p>}
    </div>
  )
}
