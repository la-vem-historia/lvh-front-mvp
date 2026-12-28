'use client'

import { useState, type ReactNode } from 'react'

import { CreditCardIcon, GiftIcon, TriangleAlertIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { textLinkClassName } from '@/components/app/page-heading'
import type { AssinaturaActions } from '@/components/app/assinatura/acesso'
import { AvisoAssinaturaView, bannerOf } from '@/components/app/assinatura/aviso'

import { ANNUAL_SAVINGS, PLAN_PRICES, formatDay, type Access, type Card, type PlanInterval } from '@/lib/lvh/assinatura'
import { formatPrice } from '@/lib/lvh/livros'
import { cn } from '@/lib/utils'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

const priceLine = (interval: 'mensal' | 'anual') =>
  interval === 'anual'
    ? `${formatPrice(PLAN_PRICES.anual)} por ano · ${formatPrice(PLAN_PRICES.anualPorMes)}/mês`
    : `${formatPrice(PLAN_PRICES.mensal)} por mês`

const CardLine = ({ card, refused }: { card?: Card; refused?: boolean }) =>
  card ? (
    <span className={cn('flex items-center gap-2', refused && 'text-destructive')}>
      <CreditCardIcon aria-hidden='true' className='size-4' strokeWidth={1.75} />
      {card.brand} final {card.last4}
      {refused && ' · recusado'}
    </span>
  ) : null

// Cabeçalho do cartão: o plano (ou a falta dele), uma etiqueta de situação e as linhas de detalhe
const Frame = ({
  title,
  badge,
  badgeClassName,
  children
}: {
  title: string
  badge: string
  badgeClassName: string
  children: ReactNode
}) => (
  <div className='border-border flex flex-col gap-5 rounded-2xl border p-6 max-md:p-5'>
    <div className='flex flex-wrap items-center justify-between gap-3'>
      <span className='font-heading text-2xl max-md:text-xl'>{title}</span>
      <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', badgeClassName)}>{badge}</span>
    </div>
    {children}
  </div>
)

const Detail = ({ children }: { children: ReactNode }) => (
  <div className='text-muted-foreground flex flex-col gap-1.5 text-sm'>{children}</div>
)

// Um botão de ação do cartão: fica pendente enquanto roda e mostra o erro, em vez de falhar calado
const useAcao = () => {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // leaves: a ação sai do app (vai para o provedor); o botão continua pendente enquanto a página troca
  const run = async (action: () => Promise<unknown>, { leaves = false } = {}) => {
    setPending(true)
    setError(null)

    try {
      await action()
      if (!leaves) setPending(false)
    } catch (reason) {
      setError((reason as Error).message)
      setPending(false)
    }
  }

  const errorLine = error && (
    <p role='alert' className='text-destructive text-sm'>
      {error}
    </p>
  )

  return { run, pending, errorLine }
}

// Cancelar: diz o que acontece antes de confirmar. Sem botão vermelho na porta de entrada, só um link
const Cancelar = ({ access, actions }: { access: Extract<Access, { kind: 'ativa' }>; actions: AssinaturaActions }) => {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) {
    return (
      <button type='button' onClick={() => setOpen(true)} className={cn(textLinkClassName, 'w-fit')}>
        Cancelar assinatura
      </button>
    )
  }

  return (
    <div className='flex flex-col gap-4'>
      <div role='alert' className='bg-sand flex gap-3 rounded-2xl p-4 text-sm text-pretty'>
        <TriangleAlertIcon className='text-clay mt-0.5 size-4 shrink-0' aria-hidden='true' />
        <p>
          Tudo continua liberado até <strong className='font-medium'>{formatDay(access.renewsAt)}</strong>. Depois, o
          livro fica fechado para edição: dá para ler, compartilhar e baixar, mas não escrever, gravar ou trocar fotos.
          {access.interval === 'anual' && ' Os meses do anual já pagos não são devolvidos.'} Você pode voltar a assinar
          quando quiser, e nada se perde.
        </p>
      </div>
      <div className='flex flex-wrap items-center gap-4'>
        <Button
          type='button'
          variant='destructive'
          size='md'
          disabled={pending}
          onClick={async () => {
            setPending(true)
            setError(null)

            try {
              await actions.cancelRenewal()
              setOpen(false)
            } catch (reason) {
              setError((reason as Error).message)
            } finally {
              setPending(false)
            }
          }}
        >
          Cancelar a renovação
        </Button>
        <button type='button' onClick={() => setOpen(false)} className={textLinkClassName}>
          Continuar assinando
        </button>
      </div>
      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}
    </div>
  )
}

const TrocarCartao = ({ actions }: { actions: AssinaturaActions }) => {
  const { run, pending, errorLine } = useAcao()

  return (
    <div className='flex flex-col gap-2'>
      <button
        type='button'
        disabled={pending}
        onClick={() => run(actions.updatePaymentMethod, { leaves: true })}
        className={cn(textLinkClassName, 'w-fit')}
      >
        Trocar o cartão
      </button>
      {errorLine}
    </div>
  )
}

// No mensal: o convite para o anual. Mostra a conta em reais e quando a troca vale
const ConviteAnual = ({ access, actions }: { access: Extract<Access, { kind: 'ativa' }>; actions: AssinaturaActions }) => {
  const { run, pending, errorLine } = useAcao()

  const change = (interval: PlanInterval) => run(() => actions.changeInterval(interval))

  if (access.nextInterval === 'anual') {
    return (
      <div className='bg-honey/25 flex flex-col gap-3 rounded-2xl p-5 text-sm max-md:p-4'>
        <p className='text-pretty'>
          <strong className='font-medium'>Muda para o anual em {formatDay(access.renewsAt)}.</strong> Nesse dia,{' '}
          {formatPrice(PLAN_PRICES.anual)} são cobrados de uma vez, e você passa a economizar{' '}
          {formatPrice(ANNUAL_SAVINGS)} por ano.
        </p>
        <button
          type='button'
          disabled={pending}
          onClick={() => change('mensal')}
          className={cn(textLinkClassName, 'w-fit')}
        >
          Continuar no mensal
        </button>
        {errorLine}
      </div>
    )
  }

  return (
    <div className='bg-honey/25 flex flex-col gap-4 rounded-2xl p-5 max-md:p-4'>
      <div className='flex flex-col gap-1'>
        <p className='text-base font-medium'>Economize {formatPrice(ANNUAL_SAVINGS)} por ano no anual</p>
        <p className='text-sm text-pretty'>
          Sai {formatPrice(PLAN_PRICES.anualPorMes)} por mês em vez de {formatPrice(PLAN_PRICES.mensal)}, o mesmo que
          dois meses grátis. A troca vale a partir de {formatDay(access.renewsAt)}, sem cobrar de novo o mês que você já
          pagou.
        </p>
      </div>
      <Button
        type='button'
        variant='honey'
        size='md'
        disabled={pending}
        className='w-fit'
        onClick={() => change('anual')}
      >
        Mudar para o anual
      </Button>
      {errorLine}
    </div>
  )
}

// O plano na página Assinatura: como está, quanto custa, quando cobra e o que dá para fazer
const CartaoAssinatura = ({ access, actions }: { access: Access; actions: AssinaturaActions }) => {
  const acao = useAcao()

  switch (access.kind) {
    // Quem ainda não assina não tem plano para mostrar num cartão: vê a situação no mesmo aviso do topo do app,
    // e os planos logo abaixo, sem nenhum escolhido
    case 'trial':
    case 'trial-acabando':
    case 'trial-encerrado':
    case 'expirada': {
      const banner = bannerOf(access)

      return banner && <AvisoAssinaturaView banner={banner} semBotao />
    }

    // Presente é assinatura: alguém já pagou o período. Sem cartão, não renova sozinha; a escolha de como continuar
    // vem logo abaixo do cartão, na página
    case 'presente':
      return (
        <Frame
          title='Assinatura de presente'
          badge={access.ending ? 'Termina em breve' : 'Ativa'}
          badgeClassName={access.ending ? 'bg-honey' : 'bg-olive text-cream'}
        >
          <Detail>
            <span className='text-foreground flex items-center gap-2'>
              <GiftIcon aria-hidden='true' className='size-4' strokeWidth={1.75} />
              Paga até {formatDay(access.until)}
              {access.ending && ` (${plural(access.daysLeft, 'dia', 'dias')})`}
            </span>
            <span>Sem cartão cadastrado: não renova sozinha.</span>
          </Detail>
        </Frame>
      )

    case 'ativa':
      return (
        <Frame
          title={access.interval === 'anual' ? 'Plano anual' : 'Plano mensal'}
          badge='Ativa'
          badgeClassName='bg-olive text-cream'
        >
          <Detail>
            <span className='text-foreground'>{priceLine(access.interval)}</span>
            <span>
              {access.interval === 'anual' ? 'Renova' : 'Próxima cobrança'} em {formatDay(access.renewsAt)}
            </span>
            <CardLine card={access.card} />
          </Detail>
          <TrocarCartao actions={actions} />
          {access.interval === 'mensal' && <ConviteAnual access={access} actions={actions} />}
          {access.interval === 'anual' && access.nextInterval === 'mensal' && (
            <p className='text-muted-foreground text-sm'>
              Passa para o mensal em {formatDay(access.renewsAt)}.{' '}
              <button
                type='button'
                disabled={acao.pending}
                onClick={() => acao.run(() => actions.changeInterval('anual'))}
                className='underline underline-offset-4'
              >
                Continuar no anual
              </button>
            </p>
          )}
          {access.interval === 'anual' && access.nextInterval !== 'mensal' && (
            <button
              type='button'
              disabled={acao.pending}
              onClick={() => acao.run(() => actions.changeInterval('mensal'))}
              className={cn(textLinkClassName, 'w-fit')}
            >
              Mudar para o mensal na renovação
            </button>
          )}
          {acao.errorLine}
          <Cancelar access={access} actions={actions} />
        </Frame>
      )

    case 'cancelamento-agendado':
      return (
        <Frame
          title={access.interval === 'anual' ? 'Plano anual' : 'Plano mensal'}
          badge='Não renova'
          badgeClassName='bg-sand'
        >
          <Detail>
            <span>
              A assinatura termina em {formatDay(access.endsAt)}
              {access.daysLeft > 0 && ` (${plural(access.daysLeft, 'dia', 'dias')})`}. Até lá, tudo continua liberado;
              depois, o livro fica fechado para edição.
            </span>
          </Detail>
          <Button
            type='button'
            variant='honey'
            size='md'
            className='w-fit'
            disabled={acao.pending}
            onClick={() => acao.run(actions.keepSubscription)}
          >
            Manter assinatura
          </Button>
          {acao.errorLine}
        </Frame>
      )

    case 'pagamento-recusado':
      return (
        <Frame
          title={access.interval === 'anual' ? 'Plano anual' : 'Plano mensal'}
          badge='Pagamento recusado'
          badgeClassName='bg-destructive text-white'
        >
          <Detail>
            <CardLine card={access.card} refused />
            <span>
              Vamos tentar de novo nos próximos dias. Se não passar até {formatDay(access.graceUntil)}, a renovação para e
              o livro fica fechado para edição.
            </span>
          </Detail>
          <Button
            type='button'
            variant='default'
            size='md'
            className='w-fit'
            disabled={acao.pending}
            onClick={() => acao.run(actions.updatePaymentMethod, { leaves: true })}
          >
            Usar outro cartão
          </Button>
          {acao.errorLine}
        </Frame>
      )
  }
}

export default CartaoAssinatura
