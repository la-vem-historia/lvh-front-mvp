'use client'

import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { ouvirReabrir, salvarEscolha, useEscolhaCookies, type EscolhaCookies } from '@/lib/cookies'

/**
 * Aviso de cookies no rodapé da tela. Aparece até a pessoa aceitar ou recusar;
 * sem resposta, o Google Analytics não carrega. O link "Preferências de cookies", no rodapé, mostra o aviso de novo.
 */
export default function AvisoCookies() {
  // undefined = ainda no servidor; null = a pessoa ainda não escolheu
  const escolha = useEscolhaCookies()
  const [reaberto, setReaberto] = useState(false)
  const aviso = useRef<HTMLDivElement>(null)
  // Quem abriu o aviso pelo rodapé recebe o foco de volta depois de escolher
  const origem = useRef<HTMLElement | null>(null)

  useEffect(
    () =>
      ouvirReabrir(() => {
        origem.current = document.activeElement as HTMLElement | null
        setReaberto(true)
        // O aviso pode já estar na tela; se não estiver, recebe o foco no efeito abaixo
        aviso.current?.focus()
      }),
    []
  )

  useEffect(() => {
    if (reaberto) aviso.current?.focus()
  }, [reaberto])

  const escolher = (nova: EscolhaCookies) => {
    salvarEscolha(nova)
    setReaberto(false)
    origem.current?.focus({ preventScroll: true })
    origem.current = null
  }

  if (escolha !== null && !reaberto) return null

  return (
    <>
      {/* No celular o aviso cobre o pé da tela: este espaço no fim da página deixa rolar até o último botão */}
      <div aria-hidden='true' className='h-40 sm:hidden' />
      <div
        ref={aviso}
        tabIndex={-1}
        role='region'
        aria-label='Aviso de cookies'
        className='fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-sm sm:p-0 outline-none print:hidden'
      >
        {/* No celular o aviso é mais curto e mais baixo: não pode cobrir o botão principal da tela */}
        <div className='bg-cream text-foreground shadow-button-hover flex flex-col gap-4 rounded-2xl border border-stone p-5 max-sm:gap-3 max-sm:p-4'>
          <p className='text-sm leading-relaxed max-sm:leading-normal'>
            <span className='max-sm:hidden'>
              Usamos cookies do Google Analytics para entender quais páginas ajudam mais quem visita o site. Nada é
              usado para anúncios, e o que você escreve no seu livro nunca entra nessa conta.
            </span>
            <span className='sm:hidden'>
              Usamos o Google Analytics para entender o uso do site. Nada vai para anúncios, e o seu livro fica fora
              disso.
            </span>
          </p>
          {escolha && (
            <p className='text-muted-foreground text-sm'>
              Hoje você {escolha === 'aceito' ? 'aceita' : 'recusa'} esses cookies.
            </p>
          )}
          {/* Recusar à esquerda e Aceitar à direita, onde fica o botão principal */}
          <div className='flex gap-2'>
            <Button variant='outline' size='md' className='flex-1' onClick={() => escolher('recusado')}>
              Recusar
            </Button>
            <Button variant='moss' size='md' className='flex-1' onClick={() => escolher('aceito')}>
              Aceitar
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
