'use client'

import { useEffect, useState } from 'react'

import { CircleCheckIcon, InfoIcon, LoaderCircleIcon } from 'lucide-react'

import { useAccess } from '@/components/app/assinatura/acesso'

import { checkCheckout, isSubscriber, reloadAccess, type Access } from '@/lib/lvh/assinatura'
import { cn } from '@/lib/utils'

type Status = 'confirmando' | 'confirmado' | 'demorando' | 'cancelado'

// assinatura: voltou do checkout do Stripe. cartao: voltou do portal, depois de trocar o cartão
export type RetornoKind = 'assinatura' | 'cartao'

// Depois de 30 segundos sem confirmação, para de esperar na tela: o e-mail avisa quando o pagamento entrar
const GIVE_UP_MS = 30_000
const INTERVAL_MS = 1500

// O que conta como confirmado: assinou e está em dia. No cartão, a renovação pendente foi paga
const confirmed = (access: Access) => isSubscriber(access) && access.kind !== 'pagamento-recusado'

// Na volta do Stripe. Com o id da sessão, a API pergunta ao próprio Stripe se foi pago e, se foi, já grava a
// assinatura (sem depender do webhook). Sem id (desistiu no checkout, ou voltou do portal), relê a conta.
// Enquanto confirma, avisa a página (onBusyChange) para travar a escolha de plano
const RetornoCheckout = ({
  kind,
  checkoutId,
  canceled,
  onBusyChange
}: {
  kind: RetornoKind
  checkoutId?: string
  canceled: boolean
  onBusyChange?: (busy: boolean) => void
}) => {
  const { set } = useAccess()
  const [status, setStatus] = useState<Status>('confirmando')

  useEffect(() => {
    onBusyChange?.(status === 'confirmando')
  }, [status, onBusyChange])

  useEffect(() => {
    const started = Date.now()
    let timer: number | undefined
    // Saiu da tela no meio de uma verificação: ela termina, mas não agenda outra nem mexe no estado
    let cancelled = false

    // Tira ?checkout / ?cartao do endereço: recarregar a página não mostra a mensagem de novo
    const cleanUrl = () => window.history.replaceState(null, '', window.location.pathname)

    const finish = (next: Status) => {
      setStatus(next)
      cleanUrl()
    }

    const check = async () => {
      // Desistiu no checkout: confere uma vez (pode ter pago em outra aba) e mostra o resultado
      if (canceled) {
        const access = await reloadAccess().catch(() => null)

        if (cancelled) return
        if (access) set(access)

        return finish(access && confirmed(access) ? 'confirmado' : 'cancelado')
      }

      if (kind === 'assinatura' && checkoutId) {
        const result = await checkCheckout(checkoutId).catch(() => null)

        if (cancelled) return

        if (result) {
          set(result.access)

          if (result.status === 'complete' && confirmed(result.access)) return finish('confirmado')
          // Voltou sem pagar, ou a sessão venceu: nada foi cobrado
          if (result.status !== 'complete') return finish('cancelado')
        }
      } else {
        const access = await reloadAccess().catch(() => null)

        if (cancelled) return
        if (access) set(access)
        if (access && confirmed(access)) return finish('confirmado')
      }

      if (Date.now() - started > GIVE_UP_MS) return finish('demorando')

      timer = window.setTimeout(check, INTERVAL_MS)
    }

    timer = window.setTimeout(check, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [kind, checkoutId, canceled, set])

  if (status === 'confirmando') {
    return (
      <div role='status' aria-live='polite' className='bg-sand flex items-start gap-4 rounded-2xl p-6 max-md:p-5'>
        <LoaderCircleIcon aria-hidden='true' className='text-moss mt-0.5 size-6 shrink-0 animate-spin' />
        <div className='flex flex-col gap-1'>
          <p className='text-base font-medium'>
            {kind === 'cartao' ? 'Confirmando o cartão novo…' : canceled ? 'Conferindo o pagamento…' : 'Confirmando o seu pagamento…'}
          </p>
          <p className='text-muted-foreground text-sm text-pretty'>
            Leva só alguns segundos. Não feche nem recarregue esta página.
          </p>
        </div>
      </div>
    )
  }

  const content: Record<Exclude<Status, 'confirmando'>, { Icon: typeof InfoIcon; text: string; className: string }> = {
    confirmado: {
      Icon: CircleCheckIcon,
      text:
        kind === 'cartao'
          ? 'Cartão atualizado. A assinatura está em dia.'
          : 'Pagamento confirmado. Bom saber que essa história vai até o fim.',
      className: 'bg-olive/15'
    },
    demorando: {
      Icon: InfoIcon,
      text:
        kind === 'cartao'
          ? 'O cartão novo foi salvo. Se havia uma cobrança pendente, ela é feita nas próximas horas e esta página se atualiza sozinha.'
          : 'O pagamento ainda não foi confirmado. Às vezes leva alguns minutos; avisamos por e-mail quando entrar.',
      className: 'bg-sand'
    },
    cancelado: {
      Icon: InfoIcon,
      text: 'Pagamento não concluído. Nada foi cobrado. Quando quiser, é só escolher o plano de novo.',
      className: 'bg-sand'
    }
  }

  const { Icon, text, className } = content[status]

  return (
    <p role='status' className={cn('flex items-start gap-3 rounded-2xl p-5 text-sm text-pretty', className)}>
      <Icon aria-hidden='true' className='mt-0.5 size-4 shrink-0' />
      {text}
    </p>
  )
}

export default RetornoCheckout
