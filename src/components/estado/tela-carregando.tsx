'use client'

import { useEffect, useState } from 'react'

import { LoaderCircleIcon } from 'lucide-react'

import { TelaEstado } from '@/components/estado/tela-estado'

// Só aparece se a espera passar disso: abaixo, a tela piscaria à toa
const ATRASO = 500

// Enquanto o app confere a conta: sem ela, a pessoa via uma tela vazia e achava que o site tinha quebrado
export function TelaCarregando({ texto = 'Abrindo o seu livro…' }: { texto?: string }) {
  const [visivel, setVisivel] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setVisivel(true), ATRASO)

    return () => clearTimeout(timer)
  }, [])

  if (!visivel) return null

  return (
    <TelaEstado titulo={texto}>
      <LoaderCircleIcon aria-hidden='true' className='text-muted-foreground size-6 animate-spin' />
    </TelaEstado>
  )
}
