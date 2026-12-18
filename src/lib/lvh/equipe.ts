// Equipe (role "admin" no banco): criar e acompanhar códigos de presente. Quem não é da equipe recebe 404 da API
// nessas rotas, então o app nem mostra o link

import { ApiError, apiFetch } from './backend'
import type { GiftMonths } from './presente'

export type GiftCodeStatus = 'em-uso' | 'disponivel' | 'todos'

// O que a equipe vê de cada código. Do resgate, só nome, e-mail, datas e até quando vale
export type AdminGiftCode = {
  code: string
  months: GiftMonths
  note: string | null
  createdAt: string
  // Nome (ou e-mail) de quem da equipe criou
  createdBy: string | null
  redeemed: {
    name: string | null
    // null: a conta foi excluída depois do resgate
    email: string | null
    redeemedAt: string
    daysInUse: number
    until: string | null
  } | null
}

// Uma consulta por sessão do app: o papel não muda enquanto a página está aberta
let adminCheck: Promise<boolean> | null = null

export function isAdmin(): Promise<boolean> {
  adminCheck ??= apiFetch<{ admin: boolean }>('/admin/me')
    .then(({ admin }) => admin)
    .catch(reason => {
      // Sem conexão: tenta de novo na próxima vez. 404/401: não é da equipe
      if (!(reason instanceof ApiError) || reason.status === 0) adminCheck = null

      return false
    })

  return adminCheck
}

// Ao sair da conta, a próxima pessoa no mesmo navegador é conferida de novo
export const forgetAdmin = () => {
  adminCheck = null
}

export async function createGiftCodes(input: { months: GiftMonths; quantity: number; note?: string }) {
  const { codes } = await apiFetch<{ codes: AdminGiftCode[] }>('/admin/gift-codes', {
    method: 'POST',
    body: { months: input.months, quantity: input.quantity, ...(input.note?.trim() ? { note: input.note.trim() } : {}) }
  })

  return codes
}

export async function listGiftCodes(status: GiftCodeStatus) {
  const { codes } = await apiFetch<{ codes: AdminGiftCode[] }>(`/admin/gift-codes?status=${status}`)

  return codes
}
