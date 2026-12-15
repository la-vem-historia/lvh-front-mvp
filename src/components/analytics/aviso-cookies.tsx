'use client'

import { Button } from '@/components/ui/button'
import { salvarEscolha, useEscolhaCookies } from '@/lib/cookies'

/**
 * Aviso de cookies no rodapé da tela. Aparece até a pessoa aceitar ou recusar;
 * sem resposta, o Google Analytics não carrega.
 */
export default function AvisoCookies() {
  // undefined = ainda no servidor; null = a pessoa ainda não escolheu
  if (useEscolhaCookies() !== null) return null

  return (
    <>
      {/* No celular o aviso cobre o pé da tela: este espaço no fim da página deixa rolar até o último botão */}
      <div aria-hidden='true' className='h-40 sm:hidden' />
      <div
        role='region'
        aria-label='Aviso de cookies'
        className='fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-sm sm:p-0 print:hidden'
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
          {/* Recusar à esquerda e Aceitar à direita, onde fica o botão principal */}
          <div className='flex gap-2'>
            <Button variant='outline' size='md' className='flex-1' onClick={() => salvarEscolha('recusado')}>
              Recusar
            </Button>
            <Button variant='moss' size='md' className='flex-1' onClick={() => salvarEscolha('aceito')}>
              Aceitar
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
