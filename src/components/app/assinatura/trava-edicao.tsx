'use client'

import type { ReactNode } from 'react'

import Link from 'next/link'
import { LockIcon } from 'lucide-react'

import { useAccess, useAssinaturaActions } from '@/components/app/assinatura/acesso'
import { PaywallView } from '@/components/app/assinatura/paywall'

import { canEdit } from '@/lib/lvh/assinatura'
import MedirPaywall from '@/components/analytics/medir-paywall'

// Em volta das telas de escrever: sem assinatura (teste acabou ou assinatura encerrada), mostra o paywall no lugar.
// Ler o livro, compartilhar e baixar ficam fora da trava.
// saida: nas telas sem o cabeçalho do app (Novo livro), o caminho de volta, que aparece acima do paywall
const TravaEdicao = ({ children, saida }: { children: ReactNode; saida?: ReactNode }) => {
  const { access, error } = useAccess()
  const actions = useAssinaturaActions()

  if (error) {
    return (
      <p role='alert' className='text-destructive mx-auto w-full max-w-7xl px-4 py-10 text-sm sm:px-6 lg:px-16'>
        {error}
      </p>
    )
  }

  if (!access) return null

  if (canEdit(access)) return children

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col px-4 py-10 max-md:py-8 sm:px-6 lg:px-16 lg:py-16'>
      <MedirPaywall access={access} />
      {saida && <div className='mb-8 max-md:mb-6'>{saida}</div>}
      <PaywallView access={access} actions={actions} />
    </div>
  )
}

// No lugar de uma ação de edição fora das telas de escrever (capa, papel, livro novo, importar cópia), quando o
// livro está fechado: diz por que a ação sumiu e leva aos planos
export const AvisoTravado = ({ children }: { children: ReactNode }) => (
  <p className='text-muted-foreground flex items-start gap-2 text-sm text-pretty'>
    <LockIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0' strokeWidth={1.75} />
    <span>
      {children}{' '}
      <Link href='/app/assinatura' className='text-foreground underline underline-offset-4'>
        Ver planos
      </Link>
    </span>
  </p>
)

export default TravaEdicao
