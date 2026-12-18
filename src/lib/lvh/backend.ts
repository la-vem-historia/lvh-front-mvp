// Cliente da API (lvh-services). A sessão vai num cookie HttpOnly que o navegador guarda e manda
// sozinho (credentials: 'include'): o JavaScript da página nunca vê o token.
// O app precisa de NEXT_PUBLIC_API_URL (local: http://localhost:3001)

import type { BookStatus, CoverColor, LoginProvider, RecipientGender, Role } from './types'

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/$/, '')

const missingApi = () =>
  new ApiError(0, 'NO_API', 'O app está sem endereço da API (NEXT_PUBLIC_API_URL). Fale com o suporte.')

// localhost e 127.0.0.1 são sites diferentes para o navegador: o cookie de sessão (SameSite=Strict)
// criado num não vai para o outro, e tudo depois do login dá 401. Em produção vale o mesmo: a API
// fica em api.lavemhistoria.com.br, no mesmo site do front
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production' && API_URL) {
  const loopback = ['localhost', '127.0.0.1', '[::1]']
  const apiHost = new URL(API_URL).hostname
  const pageHost = window.location.hostname

  if (apiHost !== pageHost && loopback.includes(apiHost) && loopback.includes(pageHost)) {
    console.warn(
      `[lvh] A API está em ${apiHost} e a página em ${pageHost}: o cookie de sessão não vai passar. ` +
        `Use o mesmo host nos dois (NEXT_PUBLIC_API_URL e o endereço do navegador).`
    )
  }
}

// Tipos do contrato (lvh-services/docs/openapi.yaml). Campos opcionais chegam como null
export type ApiUser = {
  id: string
  email: string
  name: string | null
  // Foto da conta social (o `picture` do Google). Opcional até a API passar a mandar
  avatarUrl?: string | null
  providers: LoginProvider[]
  createdAt: string
  activeBookId: string | null
  slots: { total: number; inProgress: number }
  // Assinatura no Stripe (null = nunca assinou). Opcional até a API em produção passar a mandar
  subscription?: ApiSubscription | null
  // Presente resgatado sem assinatura no cartão: acesso pago até esta data. Opcional até a API mandar
  giftUntil?: string | null
}

// Espelho da assinatura no Stripe que a API manda no user (lvh-services: PublicSubscription)
export type ApiSubscription = {
  // Status do Stripe: active, trialing, past_due, unpaid, canceled, paused
  status: string
  interval: 'mensal' | 'anual' | null
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  paymentFailedAt: string | null
  endedAt: string | null
  endedReason: 'cancelou' | 'pagamento' | 'pix' | null
  card: { brand: string; last4: string } | null
}

export type ApiBook = {
  answeredCount: number
  id: string
  role: Role
  recipientName: string
  recipientGender: RecipientGender
  childOf: 'filho' | 'filha' | null
  coverTitle: string | null
  bookName: string | null
  dedication: string | null
  coverColor: CoverColor | null
  status: BookStatus
  concludedAt: string | null
  createdAt: string
  updatedAt: string
}

// GET /me: bootstrap do app, conta e livros numa ida só
export type ApiMe = { user: ApiUser; books: ApiBook[] }

type RoleTexts = Partial<Record<Role, string>> | null

export type ApiCatalog = {
  version: number
  chapters: {
    id: string
    order: number
    title: string
    titleFor: RoleTexts
    questions: {
      id: number
      order: number
      text: string
      textFor: RoleTexts
      roles: Role[] | null
      needs: 'parceiro' | 'gravidez' | null
      optional: boolean
      aboutRecipient: boolean
    }[]
  }[]
}

// URLs de mídia assinadas, válidas até expiresAt (pelo menos 6 h): passado isso, buscar as respostas de novo
export type ApiPhoto = { id: string; url: string; caption: string; width: number | null; height: number | null; expiresAt: string }
export type ApiAudio = { id: string; url: string; seconds: number; expiresAt: string }

export type ApiAnswer = {
  questionId: number
  text: string
  photos: ApiPhoto[]
  audio: ApiAudio | null
  hasMedia: boolean
  answered: boolean
  version: number
  updatedAt: string
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export async function apiFetch<T>(path: string, { method = 'GET', body }: { method?: Method; body?: unknown } = {}) {
  if (!API_URL) throw missingApi()

  let response: Response

  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      cache: 'no-store',
      // Só manda Content-Type quando há corpo: a API recusa JSON vazio
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Sem conexão com o servidor. Confira a internet e tente de novo.')
  }

  return readResponse<T>(response)
}

async function readResponse<T>(response: Response) {
  if (response.status === 204) return undefined as T

  const data = await response.json().catch(() => null)

  // A API já manda a mensagem pronta para mostrar (ex.: código incorreto, muitas tentativas)
  if (!response.ok) {
    throw new ApiError(response.status, data?.code ?? 'UNKNOWN', data?.error ?? 'Algo deu errado. Tente de novo.')
  }

  return data as T
}

// GET que só traz o corpo quando mudou: manda a ETag guardada e recebe 304 (sem corpo) se não mudou
export async function apiGetIfChanged<T>(path: string, etag?: string) {
  if (!API_URL) throw missingApi()

  let response: Response

  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      cache: 'no-store',
      headers: etag ? { 'If-None-Match': etag } : undefined
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Sem conexão com o servidor. Confira a internet e tente de novo.')
  }

  if (response.status === 304) return { changed: false as const }

  return { changed: true as const, data: await readResponse<T>(response), etag: response.headers.get('ETag') ?? undefined }
}
