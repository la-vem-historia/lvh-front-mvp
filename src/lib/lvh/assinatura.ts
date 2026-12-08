// Assinatura: em que pé está a conta (teste, ativa, cartão recusado, encerrada) e o que a pessoa pode fazer.
// Simulada no localStorage, como o resto do app; quando o backend existir, o estado vem do provedor de pagamento
// e só o miolo de readSubscription / writeSubscription muda. A tela nunca lê o registro cru: lê getAccess()

import { countAnsweredByBook, getCurrentUser } from './api'
import { readFiscalData, saveFiscalCpf } from './nota-fiscal'
import { checkoutUrl, createCheckoutSession, settleSession, takeDueEvents, type CheckoutSession } from './pagamento'
import { ANNUAL_SAVINGS, PLAN_PRICES, TRIAL_ANSWERS, TRIAL_DAYS } from './precos'

export { ANNUAL_SAVINGS, PLAN_PRICES }

export type PlanInterval = 'mensal' | 'anual'

// Quantos dias o livro continua aberto depois de um cartão recusado, enquanto tentamos cobrar de novo
export const GRACE_DAYS = 7

// A partir de quando o teste "está acabando": faltam 3 dias ou 3 respostas
const ENDING_DAYS = 3
const ENDING_ANSWERS = 3

// Presente perto do fim: avisa uma semana antes
const GIFT_ENDING_DAYS = 7

export type Card = { brand: string; last4: string }

// O registro como o provedor de pagamento guardaria
type Subscription = {
  trialStartedAt: string
  // Sem plano enquanto a pessoa não assina
  interval?: PlanInterval
  // Fim do período já pago: próxima cobrança, ou o último dia de acesso se a renovação foi cancelada
  currentPeriodEnd?: string
  // Pediu para mudar de plano: vale na próxima renovação
  nextInterval?: PlanInterval
  cancelAtPeriodEnd?: boolean
  // Cobrança recusada: o livro continua aberto até paymentFailedAt + GRACE_DAYS
  paymentFailedAt?: string
  // Assinatura terminada (cancelou e o período acabou, ou o cartão não passou até o fim do prazo)
  endedAt?: string
  endedReason?: EndedReason
  card?: Card
  // Dia do mês em que a cobrança cai (o da primeira). Renovações voltam a ele: 31/jan → 28/fev → 31/mar
  anchorDay?: number
  // Posto pela página de estados: ignora um presente da conta, para o estado simulado aparecer
  simulated?: boolean
}

// Por que a assinatura terminou: cancelou, o cartão não passou ou o período pago com Pix acabou (Pix não renova sozinho)
export type EndedReason = 'cancelou' | 'pagamento' | 'pix'

// O que a tela precisa saber. Cada estado tem um aviso, um cartão em Pagamento e, quando trava, um paywall
export type Access =
  | { kind: 'trial'; daysLeft: number; answersLeft: number; endsAt: string; answered: number }
  | {
      kind: 'trial-acabando'
      daysLeft: number
      answersLeft: number
      endsAt: string
      answered: number
      // O que vai acabar primeiro
      reason: 'dias' | 'respostas'
    }
  // presente: os meses de presente acabaram (o teste já tinha acabado antes)
  | { kind: 'trial-encerrado'; reason: 'dias' | 'respostas' | 'presente'; answered: number }
  | { kind: 'presente'; until: string; daysLeft: number; ending: boolean; answered: number }
  | {
      kind: 'ativa'
      interval: PlanInterval
      renewsAt: string
      nextInterval?: PlanInterval
      card?: Card
      answered: number
    }
  | { kind: 'cancelamento-agendado'; interval: PlanInterval; endsAt: string; daysLeft: number; answered: number }
  | {
      kind: 'pagamento-recusado'
      interval: PlanInterval
      graceUntil: string
      daysLeft: number
      card?: Card
      answered: number
    }
  | { kind: 'expirada'; endedAt: string; reason: EndedReason; answered: number }

export type AccessKind = Access['kind']

const DAY = 24 * 60 * 60 * 1000

const addDays = (date: Date, days: number) => new Date(date.getTime() + days * DAY)

// Soma meses sem transbordar: 31/jan + 1 mês = 28/fev (ou 29), nunca 3/mar. Com anchorDay, volta ao dia da cobrança
// sempre que o mês tem esse dia, para o fim de mês não ir encolhendo a cada renovação
export const addMonths = (date: Date, months: number, anchorDay = date.getDate()) => {
  const next = new Date(date)

  next.setDate(1)
  next.setMonth(next.getMonth() + months)

  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()

  next.setDate(Math.min(anchorDay, lastDay))

  return next
}

const periodOf = (interval: PlanInterval) => (interval === 'anual' ? 12 : 1)

// Dias que faltam, arredondando para cima: falta 1 dia até o último minuto
const daysUntil = (iso: string, now: Date) => Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / DAY))

const storageKey = (email: string) => `lvh:assinatura:${email}`

// Cópia do registro de verdade, guardada na primeira simulação para poder voltar a ele
const backupKey = (email: string) => `lvh:assinatura-real:${email}`

const readSubscription = (email: string): Subscription => {
  try {
    const value = window.localStorage.getItem(storageKey(email))

    if (value) return JSON.parse(value) as Subscription
  } catch {
    // Registro corrompido: recomeça o teste, como numa conta nova
  }

  // Primeira vez: o teste começa agora
  const fresh: Subscription = { trialStartedAt: new Date().toISOString() }

  writeSubscription(email, fresh)

  return fresh
}

// Devolve se gravou. Sem espaço no navegador, quem lê continua com o estado calculado; quem muda algo avisa a pessoa
const writeSubscription = (email: string, subscription: Subscription) => {
  try {
    window.localStorage.setItem(storageKey(email), JSON.stringify(subscription))

    return true
  } catch {
    return false
  }
}

const currentEmail = async () => {
  const user = await getCurrentUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  return user.email
}

const countAnswered = async () => Object.values(await countAnsweredByBook()).reduce((sum, count) => sum + count, 0)

// Avança o registro até agora: renova o que venceu, encerra o que tinha de encerrar.
// No backend isso é o webhook do provedor; aqui roda a cada leitura
const settle = (subscription: Subscription, now: Date): Subscription => {
  const next = { ...subscription }

  if (next.endedAt || !next.interval || !next.currentPeriodEnd) return next

  if (next.paymentFailedAt) {
    if (addDays(new Date(next.paymentFailedAt), GRACE_DAYS) <= now) {
      next.endedAt = addDays(new Date(next.paymentFailedAt), GRACE_DAYS).toISOString()
      next.endedReason = 'pagamento'
    }

    return next
  }

  // Período pago acabou: ou encerra (renovação cancelada, ou pago com Pix, que não renova sozinho), ou renova
  // (já no plano novo, se pediu a troca)
  while (new Date(next.currentPeriodEnd!) <= now) {
    if (next.cancelAtPeriodEnd || !next.card) {
      next.endedAt = next.currentPeriodEnd
      next.endedReason = next.cancelAtPeriodEnd ? 'cancelou' : 'pix'
      break
    }

    if (next.nextInterval) {
      next.interval = next.nextInterval
      next.nextInterval = undefined
    }

    next.currentPeriodEnd = addMonths(
      new Date(next.currentPeriodEnd!),
      periodOf(next.interval!),
      next.anchorDay
    ).toISOString()
  }

  return next
}

// Ainda no teste: nunca assinou, não passou dos 14 dias nem das 14 respostas. Simulado, quem decide são as datas:
// numa conta com mais respostas do que o teste permite, a conta das respostas encerraria qualquer teste simulado,
// então ela para antes do aviso de "acabando"
const trialAnsweredOf = (subscription: Subscription, answered: number) =>
  subscription.simulated ? Math.min(answered, TRIAL_ANSWERS - ENDING_ANSWERS - 1) : answered

const inTrial = (subscription: Subscription, answered: number, now: Date) =>
  !subscription.interval &&
  !subscription.endedAt &&
  addDays(new Date(subscription.trialStartedAt), TRIAL_DAYS) > now &&
  trialAnsweredOf(subscription, answered) < TRIAL_ANSWERS

const accessOf = (subscription: Subscription, answered: number, giftUntil: string | undefined, now: Date): Access => {
  const { interval, currentPeriodEnd } = subscription
  const gift = giftUntil && new Date(giftUntil) > now && !subscription.simulated ? giftUntil : undefined

  // Presente sem assinatura em curso: está pago até a data do presente, e avisa uma semana antes de acabar.
  // Vale também depois de uma assinatura encerrada: quem ganhou meses volta a escrever na hora
  const present = (until: string): Access => {
    const daysLeft = daysUntil(until, now)

    return { kind: 'presente', until, daysLeft, ending: daysLeft <= GIFT_ENDING_DAYS, answered }
  }

  if (subscription.endedAt) {
    if (gift) return present(gift)

    return { kind: 'expirada', endedAt: subscription.endedAt, reason: subscription.endedReason ?? 'cancelou', answered }
  }

  if (interval && currentPeriodEnd) {
    if (subscription.paymentFailedAt) {
      const graceUntil = addDays(new Date(subscription.paymentFailedAt), GRACE_DAYS).toISOString()

      return {
        kind: 'pagamento-recusado',
        interval,
        graceUntil,
        daysLeft: daysUntil(graceUntil, now),
        card: subscription.card,
        answered
      }
    }

    if (subscription.cancelAtPeriodEnd) {
      return {
        kind: 'cancelamento-agendado',
        interval,
        endsAt: currentPeriodEnd,
        daysLeft: daysUntil(currentPeriodEnd, now),
        answered
      }
    }

    return {
      kind: 'ativa',
      interval,
      renewsAt: currentPeriodEnd,
      nextInterval: subscription.nextInterval,
      card: subscription.card,
      answered
    }
  }

  if (gift) return present(gift)

  // Teste: 14 dias ou 14 respostas, o que vier primeiro
  const endsAt = addDays(new Date(subscription.trialStartedAt), TRIAL_DAYS).toISOString()
  const daysLeft = daysUntil(endsAt, now)
  const answersLeft = Math.max(0, TRIAL_ANSWERS - trialAnsweredOf(subscription, answered))

  if (daysLeft === 0 || answersLeft === 0) {
    // Teve presente e ele acabou: o presente sempre termina depois do teste, então é ele que a pessoa sente acabar
    const giftEnded = Boolean(giftUntil && !subscription.simulated)

    return {
      kind: 'trial-encerrado',
      reason: giftEnded ? 'presente' : answersLeft === 0 ? 'respostas' : 'dias',
      answered
    }
  }

  if (daysLeft <= ENDING_DAYS || answersLeft <= ENDING_ANSWERS) {
    // O que acaba primeiro, em proporção: 2 dias de 14 pesa mais que 3 respostas de 14
    const reason = daysLeft / TRIAL_DAYS <= answersLeft / TRIAL_ANSWERS ? 'dias' : 'respostas'

    return { kind: 'trial-acabando', daysLeft, answersLeft, endsAt, answered, reason }
  }

  return { kind: 'trial', daysLeft, answersLeft, endsAt, answered }
}

export async function getAccess(now = new Date()): Promise<Access> {
  const user = await getCurrentUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  // Primeiro o que o provedor avisou (webhook), depois o que o tempo mudou (renovações, prazos)
  const answered = await countAnswered()
  const stored = readSubscription(user.email)
  const settled = settle(receiveProviderEvents(user.email, stored, user.giftUntil, answered, now), now)

  if (JSON.stringify(settled) !== JSON.stringify(stored)) writeSubscription(user.email, settled)

  return accessOf(settled, answered, user.giftUntil, now)
}

// Escrever, gravar, trocar fotos e mudar a capa. Ler, compartilhar e baixar continuam liberados em qualquer estado
export const canEdit = (access: Access) => access.kind !== 'trial-encerrado' && access.kind !== 'expirada'

// Tem assinatura: paga por ela mesma ou por um presente. O presente é só um pagamento que outra pessoa já fez;
// a diferença é que, sem cartão, ele não renova sozinho. Quem está no teste ou encerrou vê os planos
export const isSubscriber = (access: Access) =>
  access.kind === 'ativa' ||
  access.kind === 'presente' ||
  access.kind === 'cancelamento-agendado' ||
  access.kind === 'pagamento-recusado'

const update = async (change: (subscription: Subscription, now: Date) => Subscription) => {
  const email = await currentEmail()
  const now = new Date()

  if (!writeSubscription(email, change(settle(readSubscription(email), now), now))) {
    throw new Error('Não foi possível salvar. O espaço do navegador pode ter acabado.')
  }

  return getAccess(now)
}

// O cartão que a página do provedor "salvou". Pix não deixa cartão: a renovação pede outro pagamento
const DEMO_CARD: Card = { brand: 'Visa', last4: '4242' }

// Quando cai a primeira cobrança. No teste, no dia em que o teste acabaria, e num presente, quando ele acaba:
// ninguém perde os dias que faltam. Depois do teste (pelos dias ou pelas respostas), ou voltando de uma
// assinatura encerrada, hoje
const firstChargeOf = (subscription: Subscription, giftUntil: string | undefined, answered: number, now: Date) => {
  const trialEnd = addDays(new Date(subscription.trialStartedAt), TRIAL_DAYS)
  const gift = giftUntil && !subscription.simulated ? new Date(giftUntil) : now
  const free = inTrial(subscription, answered, now) ? trialEnd : now

  return gift > free ? gift : free
}

const priceOf = (interval: PlanInterval) => (interval === 'anual' ? PLAN_PRICES.anual : PLAN_PRICES.mensal)

// Assinar: cria a sessão no provedor e devolve o endereço do checkout. A assinatura só vale quando o
// webhook do pagamento chega (receiveProviderEvents), nunca na volta do checkout
export async function startSubscriptionCheckout(interval: PlanInterval): Promise<string> {
  const user = await getCurrentUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const now = new Date()
  const answered = await countAnswered()
  const subscription = settle(readSubscription(user.email), now)
  const firstCharge = firstChargeOf(subscription, user.giftUntil, answered, now)
  const later = firstCharge > now

  const session = await createCheckoutSession({
    email: user.email,
    item: { kind: 'assinatura', interval },
    description: interval === 'anual' ? 'Lá Vem História · plano anual' : 'Lá Vem História · plano mensal',
    amountToday: later ? 0 : priceOf(interval),
    freeBecause: later ? (inTrial(subscription, answered, now) ? 'teste' : 'presente') : undefined,
    // No provedor, é o fim do período de teste da assinatura (trial_end no Stripe)
    nextCharge: {
      amount: priceOf(interval),
      date: (later ? firstCharge : addMonths(now, periodOf(interval))).toISOString()
    },
    // Mensal é recorrente: só cartão. O anual pago hoje também aceita Pix
    methods: interval === 'anual' && !later ? ['cartao', 'pix'] : ['cartao'],
    cpf: readFiscalData(user.email).cpf,
    returnPath: '/app/assinatura'
  })

  return checkoutUrl(session)
}

// Cartão recusado: o portal do provedor troca o cartão e cobra o que ficou pendente
export async function startCardUpdate(): Promise<string> {
  const user = await getCurrentUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const interval = readSubscription(user.email).interval ?? 'mensal'
  const session = await createCheckoutSession({
    email: user.email,
    item: { kind: 'cartao', interval },
    description: 'Lá Vem História · trocar o cartão e pagar a renovação',
    amountToday: priceOf(interval),
    nextCharge: { amount: priceOf(interval), date: addMonths(new Date(), periodOf(interval)).toISOString() },
    methods: ['cartao'],
    cpf: readFiscalData(user.email).cpf,
    returnPath: '/app/assinatura'
  })

  return checkoutUrl(session)
}

// O webhook do provedor: aplica os pagamentos confirmados desta conta
const receiveProviderEvents = (
  email: string,
  subscription: Subscription,
  giftUntil: string | undefined,
  answered: number,
  now: Date
): Subscription => {
  const events = takeDueEvents(
    (session: CheckoutSession) =>
      session.email === email && (session.item.kind === 'assinatura' || session.item.kind === 'cartao')
  )

  if (!events.length) return subscription

  let next = settle(subscription, now)

  for (const { session } of events) {
    // O CPF confirmado no checkout vira o da conta: é para ele que sai a nota fiscal
    if (session.cpf) saveFiscalCpf(email, session.cpf)

    const card = session.method === 'pix' ? undefined : DEMO_CARD

    if (session.item.kind === 'assinatura') {
      const interval = session.item.interval
      const firstCharge = firstChargeOf(next, giftUntil, answered, now)
      const periodEnd = firstCharge > now ? firstCharge : addMonths(now, periodOf(interval))

      next = {
        trialStartedAt: next.trialStartedAt,
        interval,
        currentPeriodEnd: periodEnd.toISOString(),
        anchorDay: periodEnd.getDate(),
        card
      }
    } else {
      // Cartão novo: a cobrança pendente passou e o período recomeça hoje
      next = {
        ...next,
        paymentFailedAt: undefined,
        endedAt: undefined,
        endedReason: undefined,
        card: { brand: 'Mastercard', last4: '5100' },
        currentPeriodEnd: addMonths(now, periodOf(next.interval ?? 'mensal')).toISOString(),
        anchorDay: now.getDate()
      }
    }

    settleSession(session.id)
  }

  writeSubscription(email, next)

  return next
}

// Presente resgatado por quem já assina: os meses do presente empurram a próxima cobrança, em vez de ficarem
// parados enquanto a assinatura cobra igual. Um cartão recusado fica pago pelo presente. Devolve a data nova do fim
// do período, ou nada quando não há assinatura em curso (aí o presente vale por conta própria, como giftUntil)
export async function extendPaidPeriod(months: number): Promise<string | null> {
  const email = await currentEmail()
  const now = new Date()
  const subscription = settle(readSubscription(email), now)

  if (!subscription.interval || !subscription.currentPeriodEnd || subscription.endedAt) return null

  const from = new Date(subscription.currentPeriodEnd) > now ? new Date(subscription.currentPeriodEnd) : now
  const until = addMonths(from, months, subscription.anchorDay)
  const next: Subscription = {
    ...subscription,
    currentPeriodEnd: until.toISOString(),
    paymentFailedAt: undefined
  }

  if (!writeSubscription(email, next)) throw new Error('Não foi possível salvar. O espaço do navegador pode ter acabado.')

  return next.currentPeriodEnd!
}

// Mensal → anual (ou o contrário): vale na próxima renovação, sem cobrar de novo o mês que já foi pago
export async function changeInterval(interval: PlanInterval) {
  return update(subscription => ({
    ...subscription,
    nextInterval: interval === subscription.interval ? undefined : interval
  }))
}

// Cancelar a renovação: o acesso continua até o fim do período pago
export async function cancelRenewal() {
  return update(subscription => ({ ...subscription, cancelAtPeriodEnd: true, nextInterval: undefined }))
}

// Desistir de cancelar
export async function keepSubscription() {
  return update(subscription => ({ ...subscription, cancelAtPeriodEnd: false }))
}


// Só para a página de estados: põe a conta num estado qualquer, com datas que fazem sentido
export type SimulatedState =
  | 'trial'
  | 'trial-acabando'
  | 'trial-encerrado'
  | 'ativa-mensal'
  | 'ativa-anual'
  | 'cancelamento-agendado'
  | 'pagamento-recusado'
  | 'expirada'

export async function simulate(state: SimulatedState) {
  const email = await currentEmail()
  const now = new Date()
  const ago = (days: number) => addDays(now, -days).toISOString()
  const ahead = (days: number) => addDays(now, days).toISOString()

  const records: Record<SimulatedState, Subscription> = {
    trial: { trialStartedAt: ago(4) },
    'trial-acabando': { trialStartedAt: ago(TRIAL_DAYS - 2) },
    'trial-encerrado': { trialStartedAt: ago(TRIAL_DAYS + 1) },
    'ativa-mensal': { trialStartedAt: ago(40), interval: 'mensal', currentPeriodEnd: ahead(18), card: DEMO_CARD },
    'ativa-anual': { trialStartedAt: ago(120), interval: 'anual', currentPeriodEnd: ahead(260), card: DEMO_CARD },
    'cancelamento-agendado': {
      trialStartedAt: ago(40),
      interval: 'mensal',
      currentPeriodEnd: ahead(9),
      cancelAtPeriodEnd: true,
      card: DEMO_CARD
    },
    'pagamento-recusado': {
      trialStartedAt: ago(70),
      interval: 'mensal',
      currentPeriodEnd: ago(2),
      paymentFailedAt: ago(2),
      card: DEMO_CARD
    },
    expirada: {
      trialStartedAt: ago(90),
      interval: 'mensal',
      currentPeriodEnd: ago(12),
      endedAt: ago(12),
      endedReason: 'cancelou',
      card: DEMO_CARD
    }
  }

  if (window.localStorage.getItem(backupKey(email)) === null) {
    window.localStorage.setItem(backupKey(email), JSON.stringify(readSubscription(email)))
  }

  writeSubscription(email, { ...records[state], simulated: true })

  return getAccess(now)
}

export async function isSimulating() {
  return window.localStorage.getItem(backupKey(await currentEmail())) !== null
}

// Sai da simulação: a conta volta ao registro que tinha antes
export async function stopSimulating() {
  const email = await currentEmail()
  const backup = window.localStorage.getItem(backupKey(email))

  if (backup !== null) {
    window.localStorage.setItem(storageKey(email), backup)
    window.localStorage.removeItem(backupKey(email))
  }

  return getAccess()
}

// "12 de dezembro"; com o ano quando não é o ano corrente ("24 de novembro de 2027")
export const formatDay = (iso: string) => {
  const date = new Date(iso)
  const sameYear = date.getFullYear() === new Date().getFullYear()

  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
}

export const intervalLabel = (interval: PlanInterval) => (interval === 'anual' ? 'Anual' : 'Mensal')
