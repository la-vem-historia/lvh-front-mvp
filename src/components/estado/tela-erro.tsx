'use client'

import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { TelaEstado } from '@/components/estado/tela-estado'

// Quando algo quebra: a pessoa pode tentar de novo ou voltar ao início, e sabe a quem escrever
export function TelaErro({ tentarDeNovo }: { tentarDeNovo: () => void }) {
  return (
    <TelaEstado
      titulo='Algo deu errado por aqui.'
      texto='Não foi nada que você fez, e as suas histórias continuam guardadas. Tente de novo em instantes. Se continuar, escreva para ola@lavemhistoria.com.br.'
    >
      <div className='flex flex-col gap-3 sm:flex-row'>
        <Button variant='honey' size='cta' onClick={tentarDeNovo}>
          Tentar de novo
        </Button>
        <Button render={<Link href='/' />} nativeButton={false} variant='outline' size='cta'>
          Ir para o início
        </Button>
      </div>
    </TelaEstado>
  )
}
