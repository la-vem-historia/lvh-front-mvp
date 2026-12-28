'use client'

import { useState } from 'react'

import Link from 'next/link'

import Logo from '@/components/shadcn-studio/logo'
import Simbolo from '@/components/landing/simbolo'

import { reabrirAviso } from '@/lib/cookies'
import { EMPRESA, LEGAL_DRAFT } from '@/lib/legal'

const email = EMPRESA.email

// Links para as outras páginas do site: ajudam quem procura e o Google a achar cada uma
const links = [
  { label: 'Perguntas para a família', href: '/perguntas' },
  { label: 'Dar de presente', href: '/presente' },
  { label: 'Resgatar presente', href: '/presente/resgatar' },
  { label: 'Entrar', href: '/entrar' },
  { label: 'Privacidade', href: '/privacidade' },
  { label: 'Termos de uso', href: '/termos' }
]

const Rodape = () => {
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.location.href = `mailto:${email}`
    }
  }

  return (
    <footer className='bg-stone'>
      <div className='mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 max-sm:items-center max-sm:gap-6 max-sm:text-center sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-16'>
        <Logo />
        <Simbolo className='size-7 max-sm:hidden' />
        <div className='flex flex-col gap-3 text-sm max-sm:items-center sm:items-end'>
          <nav aria-label='Rodapé'>
            <ul className='flex flex-wrap gap-x-5 gap-y-2 max-md:gap-y-0 max-sm:justify-center'>
              {links.map(link => (
                <li key={link.href}>
                  <Link href={link.href} className='hover:text-earth transition-colors max-md:inline-flex max-md:min-h-11 max-md:min-w-11 max-md:items-center max-md:justify-center'>
                    {link.label}
                  </Link>
                </li>
              ))}
              {/* Mudar a escolha dos cookies a qualquer momento, como promete a Política de Privacidade */}
              <li>
                <button
                  type='button'
                  onClick={reabrirAviso}
                  className='cursor-pointer hover:text-earth transition-colors max-md:inline-flex max-md:min-h-11 max-md:min-w-11 max-md:items-center max-md:justify-center'
                >
                  Preferências de cookies
                </button>
              </li>
            </ul>
          </nav>
          <div className='flex flex-col gap-1 max-sm:items-center sm:items-end'>
            <button
              type='button'
              onClick={copyEmail}
              className='hover:text-earth w-fit cursor-pointer underline underline-offset-4 transition-colors max-md:min-h-11'
              aria-label={`Copiar o e-mail ${email}`}
            >
              {copied ? 'Copiado!' : email}
            </button>
            <span className='text-muted-foreground'>© {new Date().getFullYear()} Lá Vem História</span>
            {/* Quem opera o serviço, como pede o Decreto 7.962/2013 para lojas online */}
            <span className='text-muted-foreground text-xs'>
              {EMPRESA.nome} · CNPJ {EMPRESA.cnpj}
            </span>
            {EMPRESA.endereco ? (
              <span className='text-muted-foreground text-xs'>{EMPRESA.endereco}</span>
            ) : (
              LEGAL_DRAFT && (
                <mark className='bg-honey text-foreground w-fit rounded px-1 text-xs'>
                  [CONFIRMAR: endereço com CEP]
                </mark>
              )
            )}
          </div>
        </div>
      </div>
    </footer>
  )
}

export default Rodape
