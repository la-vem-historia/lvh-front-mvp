'use client'

import { useCallback, useEffect, useState } from 'react'

import { ChevronDownIcon } from 'lucide-react'

import Section from '@/components/app/section'
import { pageTitleClassName } from '@/components/app/page-heading'
import ResgatarPresente from '@/components/app/resgatar-presente'
import { useAccess, useAssinaturaActions, type AssinaturaActions } from '@/components/app/assinatura/acesso'
import CartaoAssinatura from '@/components/app/assinatura/cartao-assinatura'
import { Assinar } from '@/components/app/assinatura/paywall'
import RetornoCheckout, { type RetornoKind } from '@/components/app/assinatura/retorno-checkout'

import { getBilling } from '@/lib/lvh/api'
import { PLAN_PRICES, isSubscriber, type Access } from '@/lib/lvh/assinatura'
import { formatPrice } from '@/lib/lvh/livros'
import { formatGiftDate } from '@/lib/lvh/presente'
import type { Billing } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

// O presente que vale agora, segundo o status: no presente, até quando ele vai; para quem assina, o presente que
// adiou a primeira cobrança. No teste ou com a assinatura encerrada não há presente valendo, mesmo que a conta
// guarde uma data antiga
const presenteValendo = (access: Access, billing: Billing) =>
  access.kind === 'presente' ? access.until : isSubscriber(access) ? billing.giftUntil : undefined

// O plano: o cartão com a situação e a escolha do plano para quem não assina (teste, encerrada). No presente, a
// mesma escolha serve para continuar depois dele. Assinar cobra na hora (os presentes ainda não passam pela API,
// então o Stripe não sabe esperar o fim do presente)
export const PlanoAtual = ({ access, actions }: { access: Access; actions: AssinaturaActions }) => (
  <div className='flex flex-col gap-6'>
    <CartaoAssinatura access={access} actions={actions} />
    {access.kind === 'presente' && (
      <div className='flex flex-col gap-1'>
        <h3 className='text-base font-medium'>Continuar depois do presente</h3>
        <p className='text-muted-foreground text-sm text-pretty'>
          Escolha um plano para a assinatura seguir sem parar. A cobrança começa no dia em que você assinar, então vale
          assinar perto do fim do presente.
        </p>
      </div>
    )}
    {(!isSubscriber(access) || access.kind === 'presente') && <Assinar access={access} actions={actions} />}
  </div>
)

// Quanto sai por mês: a assinatura, as vagas a mais e o desconto do presente
const Valores = ({ billing, access }: { billing: Billing; access: Access }) => {
  // No anual, a assinatura sai R$ 24,90 por mês; as vagas a mais custam o mesmo nos dois planos
  const annual =
    (access.kind === 'ativa' || access.kind === 'cancelamento-agendado' || access.kind === 'pagamento-recusado') &&
    access.interval === 'anual'
  const base = annual ? PLAN_PRICES.anualPorMes : billing.base
  const total = base + billing.extraSlots * billing.extraPrice
  const giftUntil = presenteValendo(access, billing)

  return (
    <div className='flex flex-col gap-3'>
      <ul className='border-border flex flex-col rounded-2xl border'>
        <li className='flex items-center justify-between gap-4 px-5 py-4 text-sm max-md:px-4 max-md:py-3'>
          <span>
            Assinatura{annual && ' anual'}
            <span className='text-muted-foreground'> · inclui 1 livro em andamento</span>
          </span>
          <span className='tabular-nums'>{formatPrice(base)}</span>
        </li>
        {billing.extraSlots > 0 && (
          <li className='border-border flex items-center justify-between gap-4 border-t px-5 py-4 text-sm max-md:px-4 max-md:py-3'>
            <span>
              {plural(billing.extraSlots, 'vaga a mais', 'vagas a mais')}
              <span className='text-muted-foreground'> · {formatPrice(billing.extraPrice)} cada</span>
            </span>
            <span className='tabular-nums'>{formatPrice(billing.extraSlots * billing.extraPrice)}</span>
          </li>
        )}
        {giftUntil && (
          <li className='border-border flex items-center justify-between gap-4 border-t px-5 py-4 text-sm max-md:px-4 max-md:py-3'>
            <span>
              Presente
              <span className='text-muted-foreground'> · até {formatGiftDate(giftUntil)}</span>
            </span>
            <span className='tabular-nums'>−{formatPrice(base)}</span>
          </li>
        )}
        <li className='border-foreground flex items-center justify-between gap-4 border-t px-5 py-4 text-base font-medium max-md:px-4 max-md:py-3'>
          <span>Total por mês</span>
          <span className='tabular-nums'>{formatPrice(giftUntil ? total - base : total)}</span>
        </li>
      </ul>
      {annual && (
        <p className='text-muted-foreground text-xs'>
          No anual, os {formatPrice(PLAN_PRICES.anual)} da assinatura são cobrados de uma vez, na renovação.
        </p>
      )}
    </div>
  )
}

// Código de presente: começa fechado, só o texto sublinhado com uma seta para baixo.
// Clicar abre o campo logo abaixo (e a seta vira para cima); clicar de novo fecha
const CodigoPresente = ({ onChange }: { onChange: () => void }) => {
  const [open, setOpen] = useState(false)

  return (
    <div className='flex flex-col gap-3'>
      <button
        type='button'
        aria-expanded={open}
        aria-controls='codigo-presente-campo'
        onClick={() => setOpen(value => !value)}
        className={cn(
          'text-foreground hover:text-foreground/70 flex w-fit cursor-pointer items-center gap-1.5 text-sm font-medium underline underline-offset-4 transition-colors',
          alvoDeToqueClassName
        )}
      >
        Ganhou de presente? Resgatar código
        <ChevronDownIcon
          aria-hidden='true'
          className={cn('size-4 transition-transform duration-200', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div id='codigo-presente-campo'>
          <ResgatarPresente onChange={onChange} hideLabel />
        </div>
      )}
    </div>
  )
}

// /app/assinatura, no menu da conta. Uma seção só: o plano, com os valores logo abaixo do cartão. Quem ainda não
// assina (teste, encerrada) só vê a situação e os planos; os valores são de quem assina. Vaga a mais não se pede
// aqui: ela aparece no Novo livro, quando todas estão em uso. O código de presente é um link discreto no fim, para todos.
// A nota fiscal não tem seção: o CPF é pedido no pagamento. Os avisos do topo trazem para cá
const Assinatura = ({
  returnedFrom,
  checkoutId,
  checkoutCanceled
}: {
  returnedFrom?: RetornoKind
  checkoutId?: string
  checkoutCanceled?: boolean
}) => {
  const { access, refresh } = useAccess()
  const actions = useAssinaturaActions()
  const [billing, setBilling] = useState<Billing | null>(null)
  // Voltando do Stripe: a escolha de plano fica travada até o pagamento ser confirmado (ou não)
  const [confirming, setConfirming] = useState(Boolean(returnedFrom))

  const load = useCallback(() => {
    getBilling().then(setBilling)
  }, [])

  // Relê os valores sempre que o status muda (assinou, cancelou, trocou de plano): o presente e o total dependem dele
  useEffect(load, [load, access])

  if (!access || !billing) return null

  // Um presente resgatado muda o estado (teste vira presente): relê a assinatura junto com os valores
  const reload = () => {
    load()
    refresh()
  }

  const subscriber = isSubscriber(access)

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-10 max-md:gap-8 max-md:py-8 sm:px-6 lg:px-16 lg:py-16'>
      <h1 className={pageTitleClassName}>Assinatura</h1>

      {returnedFrom && (
        <RetornoCheckout
          kind={returnedFrom}
          checkoutId={checkoutId}
          canceled={Boolean(checkoutCanceled)}
          onBusyChange={setConfirming}
        />
      )}

      <Section
        id='plano'
        title={subscriber ? 'Seu plano' : 'Escolha seu plano'}
        description={
          subscriber
            ? 'Como está a sua assinatura, quanto custa e quando cobra.'
            : 'Assine para continuar escrevendo o seu livro. Dá para cancelar quando quiser.'
        }
      >
        {/* fieldset desabilitado trava todos os botões e campos de dentro enquanto o pagamento é confirmado */}
        <fieldset
          disabled={confirming}
          aria-busy={confirming}
          className={cn(
            'flex min-w-0 flex-col gap-6 transition-opacity duration-300',
            confirming && 'pointer-events-none opacity-40 select-none'
          )}
        >
          <PlanoAtual access={access} actions={actions} />
          {subscriber && <Valores billing={billing} access={access} />}
          <CodigoPresente onChange={reload} />
        </fieldset>
      </Section>
    </div>
  )
}

export default Assinatura
