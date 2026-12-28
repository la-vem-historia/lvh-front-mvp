// Assinatura: em que pé está a conta (teste, ativa, cartão recusado, encerrada) e o que a pessoa pode fazer.
// O estado de verdade vem da API (user.subscription no GET /me), que espelha o Stripe pelo webhook. A tela nunca
// lê o registro cru: lê getAccess().
//
// Regras (dez/2026):
// - Teste grátis: 14 dias ou 14 respostas, o que vier primeiro, contados da criação da conta. Sem cartão
// - Assinar cobra na hora: o teste acaba e a assinatura já vale (sem período de teste no Stripe)
// - Cartão recusado: o livro continua aberto por GRACE_DAYS enquanto o Stripe tenta cobrar de novo
//
// A página de estados (/app/assinatura/estados) ainda simula qualquer estado no localStorage, para revisar as
// telas sem mexer na conta. Enquanto uma simulação está ligada, ela vale no lugar do estado da API

import { applyApiUser, countAnsweredByBook, getCurrentUser, syncSession } from './api'
import { apiFetch, type ApiUser } from './backend'
import { ANNUAL_SAVINGS, PLAN_PRICES, TRIAL_ANSWERS, TRIAL_DAYS } from './precos'
import type { User } from './types'

export { ANNUAL_SAVINGS, PLAN_PRICES }

export type PlanInterval = 'mensal' | 'anual'

// Quantos dias o livro continua aberto depois de um cartão recusado, enquanto tentamos cobrar de novo.
// O mesmo prazo das tentativas no Stripe (Revenue recovery: 1 semana, depois cancela a assinatura)
export const GRACE_DAYS = 7

// A partir de quando o teste "está acabando": faltam 3 dias ou 3 respostas
const ENDING_DAYS = 3
const ENDING_ANSWERS = 3

// Presente perto do fim: avisa uma semana antes
const GIFT_ENDING_DAYS = 7

export type Card = { brand: string; last4: string }

// O registro da assinatura, no formato que as regras abaixo usam
type Subscription = {
  trialStartedAt: string
  // Sem plano enquanto a pessoa não assina
  interval?: PlanInterval
  // Fim do período já pago: próxima cobrança, ou o último dia de acesso se a renovação foi cancelada
  currentPeriodEnd?: string
  // Pediu para mudar de plano: vale na próxima renovação (só na simulação, por enquanto)
  nextInterval?: PlanInterval
  cancelAtPeriodEnd?: boolean
  // Cobrança recusada: o livro continua aberto até paymentFailedAt + GRACE_DAYS
  paymentFailedAt?: string
  // Assinatura terminada (cancelou e o período acabou, ou o cartão não passou até o fim do prazo)
  endedAt?: string
  endedReason?: EndedReason
  card?: Card
  // Dia do mês em que a cobrança cai. Só a simulação usa, para renovar sozinha
  anchorDay?: number
  // Posto pela página de estados: ignora a assinatura de verdade e um presente da conta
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

// ─── Estado de verdade (API) ─────────────────────────────────────────────────

// O Stripe manda a bandeira em minúsculas ("visa", "mastercard")
const BRANDS: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  elo: 'Elo',
  hipercard: 'Hipercard',
  diners: 'Diners',
  discover: 'Discover',
  jcb: 'JCB'
}

const cardOf = (card: Card | null | undefined): Card | undefined =>
  card ? { brand: BRANDS[card.brand] ?? card.brand.charAt(0).toUpperCase() + card.brand.slice(1), last4: card.last4 } : undefined

// user.subscription (API) → registro. O teste conta da criação da conta
const fromServer = (user: User, now: Date): Subscription => {
  const trialStartedAt = user.createdAt ?? now.toISOString()
  const remote = user.subscription

  if (!remote) return { trialStartedAt }

  const base: Subscription = {
    trialStartedAt,
    interval: remote.interval ?? 'mensal',
    currentPeriodEnd: remote.currentPeriodEnd ?? undefined,
    cancelAtPeriodEnd: remote.cancelAtPeriodEnd,
    card: cardOf(remote.card)
  }

  if (remote.status === 'canceled' || remote.status === 'paused') {
    return {
      ...base,
      endedAt: remote.endedAt ?? remote.currentPeriodEnd ?? now.toISOString(),
      endedReason: remote.endedReason ?? 'cancelou'
    }
  }

  if (remote.status === 'past_due' || remote.status === 'unpaid') {
    return { ...base, paymentFailedAt: remote.paymentFailedAt ?? now.toISOString() }
  }

  return base
}

// ─── Simulação (página de estados) ───────────────────────────────────────────

const storageKey = (email: string) => `lvh:assinatura:${email}`

// Chave da época em que a assinatura era só simulada: some na primeira leitura
const legacyBackupKey = (email: string) => `lvh:assinatura-real:${email}`

const readSimulation = (email: string): Subscription | null => {
  try {
    const value = window.localStorage.getItem(storageKey(email))

    if (!value) return null

    const record = JSON.parse(value) as Subscription

    if (record.simulated) return record

    // Registro antigo do protótipo (sem simulated): não vale mais, o estado vem da API
    window.localStorage.removeItem(storageKey(email))
    window.localStorage.removeItem(legacyBackupKey(email))
  } catch {
    // Registro corrompido: ignora
  }

  return null
}

const writeSimulation = (email: string, subscription: Subscription) => {
  try {
    window.localStorage.setItem(storageKey(email), JSON.stringify({ ...subscription, simulated: true }))

    return true
  } catch {
    return false
  }
}

// Avança a simulação até agora: renova o que venceu, encerra o que tinha de encerrar. No estado de verdade quem faz
// isso é o Stripe (e o webhook avisa a API)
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

// ─── Regras: registro → estado da tela ───────────────────────────────────────

const countAnswered = async () => Object.values(await countAnsweredByBook()).reduce((sum, count) => sum + count, 0)

// Na simulação, quem decide são as datas: numa conta com mais respostas do que o teste permite, a conta das respostas
// encerraria qualquer teste simulado, então ela para antes do aviso de "acabando"
const trialAnsweredOf = (subscription: Subscription, answered: number) =>
  subscription.simulated ? Math.min(answered, TRIAL_ANSWERS - ENDING_ANSWERS - 1) : answered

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

const sessionExpired = () => new Error('Sessão expirada. Entre de novo.')

// Estado da assinatura a partir da conta guardada no navegador (o GET /me de quando o app abriu)
export async function getAccess(now = new Date()): Promise<Access> {
  const user = await getCurrentUser()

  if (!user) throw sessionExpired()

  const answered = await countAnswered()
  const simulation = readSimulation(user.email)

  if (simulation) {
    const settled = settle(simulation, now)

    if (JSON.stringify(settled) !== JSON.stringify(simulation)) writeSimulation(user.email, settled)

    return accessOf(settled, answered, user.giftUntil, now)
  }

  return accessOf(fromServer(user, now), answered, user.giftUntil, now)
}

// Relê a conta na API antes (depois do checkout, do portal ou de um webhook que acabou de chegar)
export async function reloadAccess(): Promise<Access> {
  const user = await syncSession()

  if (!user) throw sessionExpired()

  return getAccess()
}

// Volta do checkout: a API pergunta ao Stripe se a sessão foi paga e, se foi, grava a assinatura na hora (sem
// esperar o webhook). status: open (não pagou), complete (pago) ou expired
export async function checkCheckout(
  sessionId: string
): Promise<{ status: 'open' | 'complete' | 'expired'; paid: boolean; access: Access }> {
  const { status, paid, user } = await apiFetch<{ status: 'open' | 'complete' | 'expired'; paid: boolean; user: ApiUser }>(
    `/billing/checkout/${encodeURIComponent(sessionId)}`
  )

  applyApiUser(user)

  return { status, paid, access: await getAccess() }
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

// ─── Ações (API) ─────────────────────────────────────────────────────────────

const currentEmail = async () => {
  const user = await getCurrentUser()

  if (!user) throw sessionExpired()

  return user.email
}

// Com uma simulação ligada, as ações de verdade ficariam confusas (a tela mostra um estado que não é o da conta)
const ensureNotSimulating = async () => {
  if (readSimulation(await currentEmail())) {
    throw new Error('Saia da simulação de estados (em /app/assinatura/estados) antes de mexer na assinatura.')
  }
}

// Assinar: a API abre o checkout do Stripe e devolve o endereço. A assinatura só vale quando o webhook do Stripe
// chega na API, nunca na volta do checkout (RetornoCheckout espera por ela)
export async function startSubscriptionCheckout(interval: PlanInterval): Promise<string> {
  await ensureNotSimulating()

  const { url } = await apiFetch<{ url: string }>('/billing/checkout', { method: 'POST', body: { interval } })

  return url
}

// Trocar o cartão (e, com o cartão recusado, pagar a renovação pendente): portal do Stripe
export async function startCardUpdate(): Promise<string> {
  await ensureNotSimulating()

  const { url } = await apiFetch<{ url: string }>('/billing/portal', { method: 'POST' })

  return url
}

const accountAction = async (path: string) => {
  await ensureNotSimulating()

  const { user } = await apiFetch<{ user: ApiUser }>(path, { method: 'POST' })

  applyApiUser(user)

  return getAccess()
}

// Cancelar a renovação: o acesso continua até o fim do período pago
export const cancelRenewal = () => accountAction('/billing/cancel')

// Desistir de cancelar
export const keepSubscription = () => accountAction('/billing/keep')

// Mensal ↔ anual na próxima renovação: ainda não existe na API (precisa de um agendamento no Stripe)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function changeInterval(_interval: PlanInterval): Promise<Access> {
  throw new Error(
    'A troca de plano chega em breve. Por enquanto, cancele a renovação e assine o outro plano quando este acabar.'
  )
}

// Presente resgatado por quem já assina: os meses empurrariam a próxima cobrança. Os presentes ainda não passam pela
// API (o resgate vira giftUntil, na conta), então não há período para estender. Volta quando os presentes forem reais
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function extendPaidPeriod(_months: number): Promise<string | null> {
  return null
}

// ─── Página de estados ───────────────────────────────────────────────────────

const DEMO_CARD: Card = { brand: 'Visa', last4: '4242' }

// Só para a página de estados: põe a conta num estado qualquer, com datas que fazem sentido. Fica só neste navegador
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

  if (!writeSimulation(email, records[state])) throw new Error('Não foi possível salvar a simulação neste navegador.')

  return getAccess(now)
}

export async function isSimulating() {
  return readSimulation(await currentEmail()) !== null
}

// Sai da simulação: volta ao estado de verdade, da API
export async function stopSimulating() {
  const email = await currentEmail()

  window.localStorage.removeItem(storageKey(email))
  window.localStorage.removeItem(legacyBackupKey(email))

  return getAccess()
}

// "12 de dezembro"; com o ano quando não é o ano corrente ("24 de novembro de 2027")
export const formatDay = (iso: string) => {
  const date = new Date(iso)
  const sameYear = date.getFullYear() === new Date().getFullYear()

  return date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
}

export const intervalLabel = (interval: PlanInterval) => (interval === 'anual' ? 'Anual' : 'Mensal')
