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
    <div
      role='region'
      aria-label='Aviso de cookies'
      className='fixed inset-x-0 bottom-0 z-50 p-3 sm:bottom-4 sm:left-4 sm:right-auto sm:max-w-sm sm:p-0 print:hidden'
    >
      <div className='bg-cream text-foreground shadow-button-hover flex flex-col gap-4 rounded-2xl border border-stone p-5'>
        <p className='text-sm leading-relaxed'>
          Usamos cookies do Google Analytics para entender quais páginas ajudam mais quem visita o site. Nada é
          usado para anúncios, e o que você escreve no seu livro nunca entra nessa conta.
        </p>
        <div className='flex gap-2'>
          <Button variant='moss' size='md' className='flex-1' onClick={() => salvarEscolha('aceito')}>
            Aceitar
          </Button>
          <Button variant='outline' size='md' className='flex-1' onClick={() => salvarEscolha('recusado')}>
            Recusar
          </Button>
        </div>
      </div>
    </div>
  )
}
