'use client'

import { useEffect, useState } from 'react'

import { CircleCheckIcon, InfoIcon, LoaderCircleIcon } from 'lucide-react'

import { useAccess } from '@/components/app/assinatura/acesso'

import { isSubscriber, reloadAccess, type Access } from '@/lib/lvh/assinatura'
import { cn } from '@/lib/utils'

type Status = 'confirmando' | 'confirmado' | 'demorando' | 'cancelado'

// assinatura: voltou do checkout do Stripe. cartao: voltou do portal, depois de trocar o cartão
export type RetornoKind = 'assinatura' | 'cartao'

// Depois de 20 segundos sem webhook, para de esperar na tela: o e-mail avisa quando o pagamento entrar
const GIVE_UP_MS = 20_000

// O que conta como "o Stripe confirmou": assinou e está em dia. No cartão, a renovação pendente foi paga
const confirmed = (access: Access) => isSubscriber(access) && access.kind !== 'pagamento-recusado'

// Na volta do Stripe. A volta não prova nada: o estado só muda quando o webhook chega na API, então a tela mostra
// "confirmando" e relê a conta (GET /me) até a confirmação aparecer
const RetornoCheckout = ({ kind, canceled }: { kind: RetornoKind; canceled: boolean }) => {
  const { set } = useAccess()
  const [status, setStatus] = useState<Status>(canceled ? 'cancelado' : 'confirmando')

  useEffect(() => {
    if (canceled) return

    const started = Date.now()
    let timer: number | undefined
    // Saiu da tela no meio de uma verificação: ela termina, mas não agenda outra nem mexe no estado
    let cancelled = false

    // Tira ?checkout / ?cartao do endereço: recarregar a página não mostra a confirmação de novo
    const cleanUrl = () => window.history.replaceState(null, '', window.location.pathname)

    const check = async () => {
      const access = await reloadAccess().catch(() => null)

      if (cancelled) return

      if (access) set(access)

      if (access && confirmed(access)) {
        setStatus('confirmado')
        cleanUrl()

        return
      }

      if (Date.now() - started > GIVE_UP_MS) {
        setStatus('demorando')
        cleanUrl()

        return
      }

      timer = window.setTimeout(check, 1500)
    }

    timer = window.setTimeout(check, 300)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [canceled, set])

  const content: Record<Status, { Icon: typeof InfoIcon; text: string; className: string; spin?: boolean }> = {
    confirmando: {
      Icon: LoaderCircleIcon,
      text: kind === 'cartao' ? 'Confirmando o cartão novo…' : 'Confirmando o pagamento…',
      className: 'bg-sand',
      spin: true
    },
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

  const { Icon, text, className, spin } = content[status]

  return (
    <p role='status' className={cn('flex items-start gap-3 rounded-2xl p-5 text-sm text-pretty', className)}>
      <Icon aria-hidden='true' className={cn('mt-0.5 size-4 shrink-0', spin && 'animate-spin')} />
      {text}
    </p>
  )
}

export default RetornoCheckout
