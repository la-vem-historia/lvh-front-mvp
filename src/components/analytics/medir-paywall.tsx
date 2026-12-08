'use client'

import { useEffect } from 'react'

import type { Access } from '@/lib/lvh/assinatura'
import { medirUmaVez } from '@/lib/medir'

// Por que o paywall apareceu: o teste acabou pelos dias ou pelas respostas, ou a assinatura terminou
const motivoDe = (access: Access) => {
  if (access.kind === 'trial-encerrado') return `fim_${access.reason}`
  if (access.kind === 'expirada') return `expirada_${access.reason}`

  return access.kind
}

// Conta o paywall uma vez por visita, mesmo que a pessoa passe por várias telas travadas
const MedirPaywall = ({ access }: { access: Access }) => {
  const motivo = motivoDe(access)

  useEffect(() => {
    medirUmaVez(`paywall:${motivo}`, 'ver_paywall', { motivo })
  }, [motivo])

  return null
}

export default MedirPaywall
