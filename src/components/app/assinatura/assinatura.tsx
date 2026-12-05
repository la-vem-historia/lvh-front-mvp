'use client'

import { useCallback, useEffect, useState } from 'react'

import { ChevronDownIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import Section from '@/components/app/section'
import { pageTitleClassName, textLinkClassName } from '@/components/app/page-heading'
import ResgatarPresente from '@/components/app/resgatar-presente'
import { useAccess, useAssinaturaActions, type AssinaturaActions } from '@/components/app/assinatura/acesso'
import CartaoAssinatura from '@/components/app/assinatura/cartao-assinatura'
import { Assinar } from '@/components/app/assinatura/paywall'
import RetornoCheckout from '@/components/app/assinatura/retorno-checkout'

import { getBilling, setExtraSlots } from '@/lib/lvh/api'
import { PLAN_PRICES, isSubscriber, type Access } from '@/lib/lvh/assinatura'
import { formatPrice } from '@/lib/lvh/livros'
import { formatGiftDate } from '@/lib/lvh/presente'
import type { Billing } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

// O presente que vale agora, segundo o status: no presente, até quando ele vai; para quem assina, o presente que
// adiou a primeira cobrança. No teste ou com a assinatura encerrada não há presente valendo, mesmo que a conta
// guarde uma data antiga
const presenteValendo = (access: Access, billing: Billing) =>
  access.kind === 'presente' ? access.until : isSubscriber(access) ? billing.giftUntil : undefined

// O plano: o cartão com a situação e a escolha do plano para quem não assina (teste, encerrada). No presente, a
// mesma escolha serve para continuar depois dele: a primeira cobrança só cai quando o presente acaba
export const PlanoAtual = ({ access, actions }: { access: Access; actions: AssinaturaActions }) => (
  <div className='flex flex-col gap-6'>
    <CartaoAssinatura access={access} actions={actions} />
    {access.kind === 'presente' && (
      <div className='flex flex-col gap-1'>
        <h3 className='text-base font-medium'>Continuar depois do presente</h3>
        <p className='text-muted-foreground text-sm text-pretty'>
          Escolha um plano para a assinatura seguir sem parar. Nada é cobrado antes do fim do presente.
        </p>
      </div>
    )}
    {(!isSubscriber(access) || access.kind === 'presente') && <Assinar access={access} actions={actions} />}
  </div>
)

// Vagas: a assinatura cobre um livro em andamento; cada vaga a mais é outro ao mesmo tempo
const Vagas = ({ billing, onChange }: { billing: Billing; onChange: () => void }) => {
  const [error, setError] = useState<string | null>(null)
  const freeSlots = billing.slots - billing.inProgress

  const changeSlots = async (extraSlots: number) => {
    try {
      setError(null)
      await setExtraSlots(extraSlots)
      onChange()
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  return (
    <div className='flex flex-col gap-3'>
      <p className='text-base'>
        {plural(billing.inProgress, 'livro em andamento', 'livros em andamento')} de{' '}
        {plural(billing.slots, 'vaga', 'vagas')}
      </p>
      <div className='flex flex-wrap items-center gap-4'>
        <Button type='button' variant='outline' size='md' onClick={() => changeSlots(billing.extraSlots + 1)}>
          Adicionar vaga · +{formatPrice(billing.extraPrice)}/mês
        </Button>
        {billing.extraSlots > 0 && freeSlots > 0 && (
          <button type='button' onClick={() => changeSlots(billing.extraSlots - 1)} className={textLinkClassName}>
            Tirar uma vaga livre
          </button>
        )}
      </div>
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
    </div>
  )
}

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
        <li className='flex items-center justify-between gap-4 px-5 py-4 text-sm'>
          <span>
            Assinatura{annual && ' anual'}
            <span className='text-muted-foreground'> · inclui 1 livro em andamento</span>
          </span>
          <span className='tabular-nums'>{formatPrice(base)}</span>
        </li>
        {billing.extraSlots > 0 && (
          <li className='border-border flex items-center justify-between gap-4 border-t px-5 py-4 text-sm'>
            <span>
              {plural(billing.extraSlots, 'vaga a mais', 'vagas a mais')}
              <span className='text-muted-foreground'> · {formatPrice(billing.extraPrice)} cada</span>
            </span>
            <span className='tabular-nums'>{formatPrice(billing.extraSlots * billing.extraPrice)}</span>
          </li>
        )}
        {giftUntil && (
          <li className='border-border flex items-center justify-between gap-4 border-t px-5 py-4 text-sm'>
            <span>
              Presente
              <span className='text-muted-foreground'> · até {formatGiftDate(giftUntil)}</span>
            </span>
            <span className='tabular-nums'>−{formatPrice(base)}</span>
          </li>
        )}
        <li className='border-foreground flex items-center justify-between gap-4 border-t px-5 py-4 text-base font-medium'>
          <span>Total por mês</span>
          <span className='tabular-nums'>{formatPrice(giftUntil ? total - base : total)}</span>
        </li>
      </ul>
      {annual && (
        <p className='text-muted-foreground text-xs'>
          No anual, os {formatPrice(PLAN_PRICES.anual)} da assinatura são cobrados de uma vez, na renovação.
        </p>
      )}
      <p className='text-muted-foreground text-xs'>Protótipo: nenhuma cobrança é feita.</p>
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
        className='text-foreground hover:text-foreground/70 flex w-fit cursor-pointer items-center gap-1.5 text-sm font-medium underline underline-offset-4 transition-colors'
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

// /app/assinatura, no menu da conta. Quem ainda não assina (teste, encerrada) só vê a situação e os planos;
// vagas e valores são de quem assina. O código de presente é um link discreto embaixo do plano, para todos.
// A nota fiscal não tem seção: o CPF é pedido no pagamento. Os avisos do topo trazem para cá
const Assinatura = ({ checkoutId, checkoutCanceled }: { checkoutId?: string; checkoutCanceled?: boolean }) => {
  const { access, refresh } = useAccess()
  const actions = useAssinaturaActions()
  const [billing, setBilling] = useState<Billing | null>(null)

  const load = useCallback(() => {
    getBilling().then(setBilling)
  }, [])

  // Relê os valores sempre que o status muda (assinou, cancelou, trocou de plano): o presente e o total dependem dele
  useEffect(load, [load, access])

  // A página só aparece depois de carregar, então o navegador não acha a âncora sozinho (#vagas, vindo de Meus
  // livros): rola até ela assim que as seções existem
  const ready = Boolean(access && billing)

  useEffect(() => {
    if (ready && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView()
  }, [ready])

  if (!access || !billing) return null

  // Um presente resgatado muda o estado (teste vira presente): relê a assinatura junto com os valores
  const reload = () => {
    load()
    refresh()
  }

  const subscriber = isSubscriber(access)

  return (
    <div className='mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-10 sm:px-6 lg:px-16 lg:py-16'>
      <h1 className={pageTitleClassName}>Assinatura</h1>

      {checkoutId && <RetornoCheckout checkoutId={checkoutId} canceled={Boolean(checkoutCanceled)} />}

      <Section
        id='plano'
        title={subscriber ? 'Seu plano' : 'Escolha seu plano'}
        description={
          subscriber
            ? 'Como está a sua assinatura, quanto custa e quando cobra.'
            : 'Assine para continuar escrevendo o seu livro. Dá para cancelar quando quiser.'
        }
      >
        <div className='flex flex-col gap-6'>
          <PlanoAtual access={access} actions={actions} />
          <CodigoPresente onChange={reload} />
        </div>
      </Section>

      {subscriber && (
        <>
          <Section
            id='vagas'
            title='Livros ao mesmo tempo'
            description='A assinatura cobre um livro em andamento. Para escrever dois ao mesmo tempo, adicione uma vaga. Livro concluído não ocupa vaga.'
          >
            <Vagas billing={billing} onChange={load} />
          </Section>

          <Section id='valores' title='Valores' description='Quanto você paga por mês, com as vagas e o presente.'>
            <Valores billing={billing} access={access} />
          </Section>
        </>
      )}
    </div>
  )
}

export default Assinatura
