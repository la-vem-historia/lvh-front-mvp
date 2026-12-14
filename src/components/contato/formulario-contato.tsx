'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'

import { CircleCheckIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

import { medir } from '@/lib/medir'

// De onde veio a mensagem: o FAQ da landing ou a página de Ajuda. Vai no assunto do e-mail para a equipe
export type OrigemContato = 'duvidas' | 'ajuda'

type Props = {
  origem: OrigemContato
  // Quem está logado já chega com o nome e o e-mail preenchidos
  nome?: string
  email?: string
}

// Formulário de contato: /api/contato guarda a mensagem e avisa a equipe por e-mail, e a resposta vai para
// o e-mail que a pessoa deixou
const FormularioContato = ({ origem, nome, email }: Props) => {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const data = { ...Object.fromEntries(new FormData(event.currentTarget)), origem }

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
      // Lead é só quem pergunta pela landing. Na Ajuda escreve quem já usa o app, e isso não conta como lead no GA4
      if (origem === 'duvidas') medir('generate_lead', { origem })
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
          <p className='font-heading text-xl'>
            {origem === 'ajuda' ? 'Recebemos a sua mensagem.' : 'Recebemos a sua dúvida.'}
          </p>
          <p className='text-muted-foreground text-sm text-pretty'>
            Vamos responder no e-mail que você deixou. Obrigado por escrever.
          </p>
        </div>
      </div>
    )
  }

  const id = (campo: string) => `contato-${origem}-${campo}`

  return (
    <form onSubmit={handleSubmit} className='flex flex-col gap-4'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='flex flex-col gap-2'>
          <Label htmlFor={id('nome')}>Nome</Label>
          <Input id={id('nome')} name='name' autoComplete='name' maxLength={120} defaultValue={nome} required />
        </div>
        <div className='flex flex-col gap-2'>
          <Label htmlFor={id('email')}>E-mail</Label>
          <Input
            id={id('email')}
            name='email'
            type='email'
            autoComplete='email'
            maxLength={254}
            defaultValue={email}
            required
          />
        </div>
      </div>
      <div className='flex flex-col gap-2'>
        <Label htmlFor={id('mensagem')}>{origem === 'ajuda' ? 'Como podemos ajudar?' : 'Sua dúvida'}</Label>
        <Textarea id={id('mensagem')} name='message' required minLength={5} maxLength={4000} rows={5} />
      </div>
      {/* Isca para robôs: fica escondida e quem preenche é descartado em silêncio */}
      <input type='text' name='site' tabIndex={-1} autoComplete='off' aria-hidden='true' className='hidden' />
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
      <Button type='submit' variant='honey' size='cta' disabled={status === 'sending'} className='w-full sm:w-fit'>
        {status === 'sending' ? 'Enviando…' : origem === 'ajuda' ? 'Enviar mensagem' : 'Enviar dúvida'}
      </Button>
    </form>
  )
}

export default FormularioContato
