// Cartão-presente: alguém compra meses de Lá Vem História para outra pessoa contar a própria história.
// O resgate é de verdade (API: POST /gift-codes/redeem), e os códigos criados pela equipe já valem.
// A compra pelo site ainda é protótipo: os cartões comprados ficam no navegador de quem comprou (localStorage),
// nenhum pagamento é cobrado e nenhum e-mail é enviado

import { applyApiUser } from './api'
import { apiFetch, type ApiUser } from './backend'
import { PLAN_PRICES } from './precos'
import {
  checkoutUrl,
  createCheckoutSession,
  getCheckoutSession,
  settleSession,
  takeDueEvents,
  type GiftInput
} from './pagamento'

const GIFTS_KEY = 'lvh:presentes'
// Código digitado antes de a pessoa ter conta: é aplicado assim que ela entra no app
const PENDING_KEY = 'lvh:presente-pendente'

// Preço do mês avulso; o presente fica mais barato por mês quanto mais meses. 12 meses custam o mesmo que o anual
export const MONTHLY_PRICE = PLAN_PRICES.mensal

export const GIFT_OPTIONS = [
  { months: 1, price: MONTHLY_PRICE },
  { months: 3, price: 84.9 },
  { months: 6, price: 159.9 },
  { months: 12, price: PLAN_PRICES.anual }
] as const

export type GiftMonths = (typeof GIFT_OPTIONS)[number]['months']

// "1 mês", "6 meses"
export const monthsLabel = (months: number) => (months === 1 ? '1 mês' : `${months} meses`)

// A opção que leva o selo de recomendada e vem marcada por padrão
export const FEATURED_MONTHS: GiftMonths = 6

// Lê o ?meses= da URL, vindo da escolha feita na landing
export const parseGiftMonths = (value: unknown): GiftMonths =>
  GIFT_OPTIONS.find(option => String(option.months) === value)?.months ?? FEATURED_MONTHS

export const pricePerMonth = (option: (typeof GIFT_OPTIONS)[number]) => option.price / option.months

// Quanto sai mais barato que pagar mês a mês, em %
export const savingsOf = (option: (typeof GIFT_OPTIONS)[number]) =>
  Math.round((1 - option.price / (MONTHLY_PRICE * option.months)) * 100)

export type GiftDelivery = 'email' | 'pdf'

export type GiftCard = {
  code: string
  months: GiftMonths
  price: number
  recipientName: string
  message?: string
  buyerName: string
  buyerEmail: string
  // CPF de quem comprou, confirmado no checkout: a nota fiscal do presente sai para quem pagou
  buyerCpf?: string
  // E-mail de quem ganha: o cartão vai direto para ele. No PDF, o cartão vai para quem comprou
  delivery: GiftDelivery
  recipientEmail?: string
  createdAt: string
  redeemedAt?: string
}

const read = (): Record<string, GiftCard> => {
  try {
    return JSON.parse(window.localStorage.getItem(GIFTS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

const write = (gifts: Record<string, GiftCard>) => window.localStorage.setItem(GIFTS_KEY, JSON.stringify(gifts))

// Sem letras e números que se confundem (O e 0, I e 1), para ditar ou digitar sem erro
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const newCode = () => {
  const values = crypto.getRandomValues(new Uint32Array(8))
  const chars = [...values].map(value => ALPHABET[value % ALPHABET.length])

  return `LVH-${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

// Aceita o código com ou sem traços, em maiúscula ou minúscula
export const normalizeCode = (code: string) => {
  const letters = code.toUpperCase().replace(/[^A-Z0-9]/g, '')
  // Só tira o "LVH" quando ele é o prefixo: um código cujo corpo começa por LVH, digitado sem o prefixo, fica inteiro
  const clean = letters.length === 11 && letters.startsWith('LVH') ? letters.slice(3) : letters

  return clean.length === 8 ? `LVH-${clean.slice(0, 4)}-${clean.slice(4)}` : code.trim().toUpperCase()
}

export async function createGiftCard(
  input: Omit<GiftCard, 'code' | 'price' | 'createdAt' | 'redeemedAt'>
): Promise<GiftCard> {
  const option = GIFT_OPTIONS.find(item => item.months === input.months)

  if (!option) throw new Error('Escolha 1, 3, 6 ou 12 meses.')

  const gifts = read()
  let code = newCode()

  while (gifts[code]) code = newCode()

  const gift: GiftCard = {
    ...input,
    recipientName: input.recipientName.trim(),
    message: input.message?.trim() || undefined,
    buyerName: input.buyerName.trim(),
    buyerEmail: input.buyerEmail.trim().toLowerCase(),
    recipientEmail: input.delivery === 'email' ? input.recipientEmail?.trim().toLowerCase() : undefined,
    code,
    price: option.price,
    createdAt: new Date().toISOString()
  }

  write({ ...gifts, [code]: gift })

  return gift
}

export async function getGiftCard(code: string): Promise<GiftCard | null> {
  return read()[normalizeCode(code)] ?? null
}

// O que o resgate devolve: o código, os meses e até quando a conta ficou paga
export type RedeemedGift = { code: string; months: GiftMonths; until: string | null }

// Resgate pela API. Quem já assina no cartão: os meses empurram a próxima cobrança. Quem não assina: os meses
// somam ao presente que já vale (um segundo código começa quando o primeiro acaba)
export async function redeemGiftCard(code: string): Promise<{ gift: RedeemedGift; until: string | null }> {
  const { user, gift } = await apiFetch<{ user: ApiUser; gift: RedeemedGift }>('/gift-codes/redeem', {
    method: 'POST',
    body: { code: normalizeCode(code) }
  })

  applyApiUser(user)

  // O cartão comprado neste navegador (protótipo da compra) também fica marcado como usado
  const gifts = read()

  if (gifts[gift.code]) write({ ...gifts, [gift.code]: { ...gifts[gift.code], redeemedAt: new Date().toISOString() } })

  return { gift, until: gift.until }
}

// validUntil: a API ainda não manda. Quando mandar, a tela de resgate mostra a data no lugar da regra geral
export type GiftLookup = { code: string; months: GiftMonths; available: boolean; validUntil?: string }

// Consulta sem conta (página /presente): se o código existe, de quantos meses é e se ainda está livre
export async function lookupGiftCode(code: string): Promise<GiftLookup | null> {
  try {
    return await apiFetch<GiftLookup>(`/gift-codes/${encodeURIComponent(normalizeCode(code))}`)
  } catch {
    return null
  }
}

// Comprar: o pagamento é único e acontece na página do provedor (aceita cartão e Pix).
// O cartão-presente só é criado quando o webhook confirma o pagamento
export async function startGiftCheckout(input: GiftInput): Promise<string> {
  const option = GIFT_OPTIONS.find(item => item.months === input.months)

  if (!option) throw new Error('Escolha 1, 3, 6 ou 12 meses.')

  const session = await createCheckoutSession({
    item: { kind: 'presente', gift: input },
    description: `Cartão-presente · ${monthsLabel(input.months)} de Lá Vem História`,
    amountToday: option.price,
    methods: ['cartao', 'pix'],
    returnPath: '/presente'
  })

  return checkoutUrl(session)
}

// O webhook do presente: cria o cartão quando o pagamento da sessão chega. Uma vez só: recarregar a página
// devolve o mesmo cartão
export async function receiveGiftPayment(checkoutId: string): Promise<GiftCard | null> {
  const session = await getCheckoutSession(checkoutId)

  if (!session || session.item.kind !== 'presente') return null
  if (session.result) return getGiftCard(session.result)
  if (!takeDueEvents(item => item.id === checkoutId).length) return null

  const gift = await createGiftCard({ ...session.item.gift, buyerCpf: session.cpf })

  settleSession(checkoutId, gift.code)

  return gift
}

// Guarda o código de quem ainda vai criar a conta
export const savePendingGift = (code: string) => window.localStorage.setItem(PENDING_KEY, normalizeCode(code))

// Ao entrar no app, aplica o código guardado; devolve o resgate, ou nada se não havia código ou ele não vale mais
export async function redeemPendingGift() {
  const code = window.localStorage.getItem(PENDING_KEY)

  if (!code) return null

  window.localStorage.removeItem(PENDING_KEY)

  try {
    return await redeemGiftCard(code)
  } catch {
    return null
  }
}

// Validade do código, a mesma dos Termos de Uso (seção 7): 24 meses a partir da compra
export const GIFT_VALID_MONTHS = 24

// Último dia para resgatar. Comprado em 29 de fevereiro, vence em 28 quando o ano não é bissexto
export const giftValidUntil = (createdAt: string) => {
  const date = new Date(createdAt)
  const day = date.getDate()

  date.setMonth(date.getMonth() + GIFT_VALID_MONTHS)
  if (date.getDate() !== day) date.setDate(0)

  return date.toISOString()
}

export const formatGiftDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })

// "28/12/2028", para o verso do cartão, onde o espaço é pouco
export const formatGiftShortDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')
