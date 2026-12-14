import type { User } from '@/lib/lvh/types'

// Chave da conta no navegador. O app guarda ali um espelho da conta ao entrar e apaga ao sair ou quando a sessão
// vence (lib/lvh/api.ts). Fica neste arquivo pequeno, sem React, para a landing e o /entrar lerem sem carregar o
// api.ts inteiro; o api.ts também é importado por páginas do servidor, onde hooks não podem entrar
export const USER_KEY = 'lvh:user'

export type ContaSalva = Pick<User, 'name' | 'avatar' | 'socialAvatar'>

export const lerContaBruta = () => {
  try {
    return window.localStorage.getItem(USER_KEY)
  } catch {
    return null
  }
}

export const paraContaSalva = (raw: string | null): ContaSalva | null => {
  try {
    const user = raw ? (JSON.parse(raw) as Partial<User>) : null

    return typeof user?.name === 'string' ? { name: user.name, avatar: user.avatar, socialAvatar: user.socialAvatar } : null
  } catch {
    return null
  }
}

// A conta que este navegador lembra, ou null. Só diz que a pessoa entrou aqui antes: quem confere se a sessão ainda
// vale é o /app, que volta para /entrar se ela venceu
export const lerContaSalva = () => paraContaSalva(lerContaBruta())
