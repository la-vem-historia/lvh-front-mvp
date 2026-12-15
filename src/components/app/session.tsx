'use client'

import { createContext, use, useEffect, useState, type ReactNode } from 'react'

import { usePathname, useRouter } from 'next/navigation'

import { TelaCarregando } from '@/components/estado/tela-carregando'
import { TelaErro } from '@/components/estado/tela-erro'

import { getCurrentUser, syncSession, updateUser } from '@/lib/lvh/api'
import { redeemPendingGift } from '@/lib/lvh/presente'
import type { User, UserChanges } from '@/lib/lvh/types'
import { conferirLoginGoogle, medir } from '@/lib/medir'

const ONBOARDING_PATH = '/app/boas-vindas'

type Session = {
  user: User
  update: (changes: UserChanges) => Promise<User>
  // Relê a conta depois de criar, abrir ou excluir um livro
  refresh: () => Promise<User | null>
}

const SessionContext = createContext<Session | null>(null)

// Guarda das páginas do app: sem sessão, volta para /entrar; sem onboarding, vai para ele
export const SessionProvider = ({ children }: { children: ReactNode }) => {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<User | null>(null)
  // Falha inesperada ao abrir a conta: antes, a tela ficava vazia para sempre
  const [falhou, setFalhou] = useState(false)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    let active = true

    const load = async () => {
      // Confere a sessão no servidor uma vez ao abrir o app; depois lê do navegador
      let current = await syncSession()

      // Voltando do login com o Google: conta sem livro é conta nova
      if (current) conferirLoginGoogle(!current.onboarded)

      // Código de presente digitado antes de ter conta: vale assim que a pessoa entra
      const presente = current ? await redeemPendingGift() : null

      if (presente) {
        medir('resgatar_presente', { meses: presente.gift.months })
        current = await getCurrentUser()
      }

      if (!active) return
      if (current) setUser(current)
      else router.replace('/entrar')
    }

    load().catch(reason => {
      console.error(reason)
      if (active) setFalhou(true)
    })

    return () => {
      active = false
    }
  }, [router, tentativa])

  const needsOnboarding = Boolean(user && !user.onboarded && pathname !== ONBOARDING_PATH)

  useEffect(() => {
    if (needsOnboarding) router.replace(ONBOARDING_PATH)
  }, [needsOnboarding, router])

  if (falhou) {
    return (
      <TelaErro
        tentarDeNovo={() => {
          setFalhou(false)
          setTentativa(atual => atual + 1)
        }}
      />
    )
  }

  if (!user || needsOnboarding) return <TelaCarregando />

  const update = async (changes: UserChanges) => {
    const next = await updateUser(changes)

    setUser(next)

    return next
  }

  const refresh = async () => {
    const next = await getCurrentUser()

    if (next) setUser(next)

    return next
  }

  return <SessionContext value={{ user, update, refresh }}>{children}</SessionContext>
}

const useSession = () => {
  const session = use(SessionContext)

  if (!session) throw new Error('useSession precisa estar dentro do SessionProvider')

  return session
}

export const useUser = () => useSession().user

export const useUpdateUser = () => useSession().update

export const useRefreshUser = () => useSession().refresh
