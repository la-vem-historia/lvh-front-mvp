'use client'

import { useState, type ReactNode } from 'react'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CreditCardIcon, GiftIcon, HourglassIcon, LockIcon, SparklesIcon, XIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useAccess } from '@/components/app/assinatura/acesso'

import { canEdit, formatDay, type Access } from '@/lib/lvh/assinatura'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

type Tone = 'calmo' | 'urgente' | 'travado' | 'alerta'

export type Banner = {
  tone: Tone
  Icon: LucideIcon
  text: ReactNode
  cta: { label: string; href: string }
  // Só o teste e o cancelamento agendado podem ser fechados: o resto pede uma ação para não perder o livro
  dismissible?: boolean
  // Versão curta para o celular: com ela, o aviso vira uma faixa de duas linhas, com o link no fim do texto
  short?: ReactNode
}

// Um aviso por estado. Ativa sem pendência não tem aviso: quem paga em dia não vê cobrança no topo
export const bannerOf = (access: Access): Banner | null => {
  switch (access.kind) {
    case 'trial':
      return {
        tone: 'calmo',
        Icon: SparklesIcon,
        text: (
          <>
            Teste grátis: faltam <strong className='font-medium'>{plural(access.daysLeft, 'dia', 'dias')}</strong> ou{' '}
            <strong className='font-medium'>{plural(access.answersLeft, 'resposta', 'respostas')}</strong>, o que vier
            primeiro.
          </>
        ),
        short: (
          <>
            Teste grátis: <strong className='font-medium'>{plural(access.daysLeft, 'dia', 'dias')}</strong> ou{' '}
            <strong className='font-medium'>{plural(access.answersLeft, 'resposta', 'respostas')}</strong>.
          </>
        ),
        cta: { label: 'Ver planos', href: '/app/assinatura' },
        dismissible: true
      }

    case 'trial-acabando':
      return {
        tone: 'urgente',
        Icon: HourglassIcon,
        text:
          access.reason === 'dias' ? (
            <>
              Seu teste grátis acaba{' '}
              <strong className='font-medium'>
                {access.daysLeft === 1 ? 'amanhã' : `em ${access.daysLeft} dias`}
              </strong>
              . Assine para não parar no meio da história.
            </>
          ) : (
            <>
              {access.answersLeft === 1 ? 'Falta' : 'Faltam'}{' '}
              <strong className='font-medium'>{plural(access.answersLeft, 'resposta', 'respostas')}</strong> no teste
              grátis. Assine para continuar escrevendo depois delas.
            </>
          ),
        cta: { label: 'Escolher plano', href: '/app/assinatura' }
      }

    case 'trial-encerrado':
      return {
        tone: 'travado',
        Icon: LockIcon,
        text: (
          <>
            {access.reason === 'presente' ? 'Os meses de presente acabaram.' : 'O teste grátis acabou.'} Suas
            respostas estão guardadas: assine para continuar de onde parou.
          </>
        ),
        cta: { label: 'Assinar', href: '/app/assinatura' }
      }

    case 'presente':
      if (!access.ending) return null

      return {
        tone: 'urgente',
        Icon: GiftIcon,
        text: (
          <>
            Sua assinatura de presente termina em <strong className='font-medium'>{formatDay(access.until)}</strong>.
            Escolha um plano para continuar escrevendo depois.
          </>
        ),
        cta: { label: 'Escolher plano', href: '/app/assinatura' }
      }

    case 'ativa':
      return null

    case 'cancelamento-agendado':
      return {
        tone: 'calmo',
        Icon: HourglassIcon,
        text: (
          <>
            Sua assinatura termina em <strong className='font-medium'>{formatDay(access.endsAt)}</strong>. Depois disso,
            o livro fica fechado para edição.
          </>
        ),
        short: (
          <>
            Sua assinatura termina em <strong className='font-medium'>{formatDay(access.endsAt)}</strong>.
          </>
        ),
        cta: { label: 'Manter assinatura', href: '/app/assinatura' },
        // Quem cancelou já decidiu: o lembrete pode sair do caminho
        dismissible: true
      }

    case 'pagamento-recusado':
      return {
        tone: 'alerta',
        Icon: CreditCardIcon,
        text: (
          <>
            Não conseguimos cobrar no cartão{access.card ? ` final ${access.card.last4}` : ''}. Atualize o pagamento
            até <strong className='font-medium'>{formatDay(access.graceUntil)}</strong> para continuar escrevendo.
          </>
        ),
        cta: { label: 'Atualizar pagamento', href: '/app/assinatura' }
      }

    case 'expirada':
      return {
        tone: 'travado',
        Icon: LockIcon,
        text: <>Sua assinatura terminou. O livro está fechado para edição, mas tudo o que você escreveu continua aqui.</>,
        cta: { label: 'Voltar a assinar', href: '/app/assinatura' }
      }
  }
}

const toneClassName: Record<Tone, string> = {
  calmo: 'bg-sand text-foreground',
  urgente: 'bg-honey/35 text-foreground',
  travado: 'bg-moss text-cream',
  alerta: 'bg-clay text-cream'
}

const ctaVariant: Record<Tone, 'outline' | 'honey' | 'inverse'> = {
  calmo: 'outline',
  urgente: 'honey',
  travado: 'honey',
  alerta: 'inverse'
}

// Na página Assinatura, o mesmo aviso fica um tom mais escuro: ali ele é a situação da conta, não um lembrete
const pageToneClassName: Record<Tone, string> = {
  ...toneClassName,
  calmo: 'bg-stone text-foreground',
  urgente: 'bg-honey/60 text-foreground'
}

// A faixa em si, sem estado: a página de estados usa esta para mostrar todas lado a lado.
// semBotao: na página Assinatura, onde os planos já estão logo abaixo e o botão só levaria para a mesma página
export const AvisoAssinaturaView = ({
  banner,
  onDismiss,
  semBotao = false,
  className
}: {
  banner: Banner
  onDismiss?: () => void
  semBotao?: boolean
  className?: string
}) => {
  const { tone, Icon, text, cta, dismissible, short } = banner
  // No celular, o lembrete calmo vira uma faixa de duas linhas: texto curto com o link no fim e o X ao lado.
  // Na página Assinatura (semBotao) ele continua inteiro, sem link para a própria página
  const compacto = Boolean(short) && !semBotao

  return (
    <div
      role={tone === 'alerta' ? 'alert' : 'status'}
      className={cn(
        'flex items-center gap-4 rounded-2xl px-5 py-3 text-sm',
        compacto ? 'max-sm:gap-1 max-sm:py-1.5 max-sm:pr-1.5 max-sm:pl-4' : 'max-sm:flex-col max-sm:items-start',
        semBotao ? cn(pageToneClassName[tone], 'py-4') : toneClassName[tone],
        className
      )}
    >
      <p className='flex flex-1 items-start gap-3 text-pretty'>
        <Icon aria-hidden='true' className='mt-0.5 size-4 shrink-0' strokeWidth={1.75} />
        <span className={cn(compacto && 'max-sm:hidden')}>{text}</span>
        {compacto && (
          <span className='sm:hidden'>
            {short}{' '}
            <Link href={cta.href} className={cn('font-medium whitespace-nowrap underline underline-offset-4', alvoDeToqueClassName)}>
              {cta.label}
            </Link>
          </span>
        )}
      </p>
      <div className={cn('flex shrink-0 items-center gap-2', !compacto && 'max-sm:w-full max-sm:pl-7', semBotao && 'hidden')}>
        <Button
          render={<Link href={cta.href} />}
          nativeButton={false}
          variant={ctaVariant[tone]}
          size='md'
          className={cn(compacto && 'max-sm:hidden')}
        >
          {cta.label}
        </Button>
        {dismissible && onDismiss && (
          <Button
            type='button'
            variant='ghost'
            size='icon-lg'
            onClick={onDismiss}
            aria-label='Fechar aviso'
            className={alvoDeToqueClassName}
          >
            <XIcon />
          </Button>
        )}
      </div>
    </div>
  )
}

const DISMISS_KEY = 'lvh:aviso-assinatura-fechado'

// O aviso no topo do app. Some na própria página da assinatura, que já diz tudo, e no primeiro livro (boas-vindas)
const AvisoAssinatura = () => {
  const { access } = useAccess()
  const pathname = usePathname()
  // No servidor não há sessionStorage; lá o aviso nem aparece, porque a assinatura só carrega no navegador
  const [dismissed, setDismissed] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : window.sessionStorage.getItem(DISMISS_KEY)
  )

  if (!access || pathname.startsWith('/app/assinatura') || pathname === '/app/boas-vindas') return null

  // Na tela de responder travada o paywall já ocupa a página: o aviso só repetiria
  if (!canEdit(access) && pathname.startsWith('/app/pergunta')) return null

  const banner = bannerOf(access)

  // Fechar vale para o estado em que foi fechado: se o teste passa a estar acabando, o aviso volta
  if (!banner || dismissed === access.kind) return null

  const dismiss = () => {
    window.sessionStorage.setItem(DISMISS_KEY, access.kind)
    setDismissed(access.kind)
  }

  // No celular, a tela de responder precisa de toda a altura: o lembrete calmo (teste, cancelamento agendado)
  // fica nas outras telas. Os avisos que pedem ação continuam aparecendo
  const escondeNoCelular = pathname.startsWith('/app/pergunta') && banner.tone === 'calmo'

  return (
    <div className={cn('mx-auto w-full max-w-7xl px-4 pt-4 sm:px-6 lg:px-16', escondeNoCelular && 'max-sm:hidden')}>
      <AvisoAssinaturaView banner={banner} onDismiss={dismiss} />
    </div>
  )
}

export default AvisoAssinatura
