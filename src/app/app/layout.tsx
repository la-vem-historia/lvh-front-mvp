import type { Metadata } from 'next'

import AppHeader from '@/components/app/app-header'
import { SessionProvider } from '@/components/app/session'
import { AccessProvider } from '@/components/app/assinatura/acesso'
import AvisoAssinatura from '@/components/app/assinatura/aviso'
import { Toaster } from '@/components/ui/toast'

// O app é da pessoa logada: nada aqui vai para os buscadores
export const metadata: Metadata = {
  robots: { index: false, follow: false }
}

export default function AppLayout({ children }: LayoutProps<'/app'>) {
  return (
    <SessionProvider>
      <AccessProvider>
        <div className='flex min-h-svh flex-col'>
          <AppHeader />
          {/* Aviso da assinatura (teste acabando, cartão recusado...), logo abaixo do header.
              Some na tela cheia da pergunta, junto com o header */}
          <div className='[:root[data-escrita]:fullscreen_&]:hidden'>
            <AvisoAssinatura />
          </div>
          <main className='flex flex-1 flex-col'>{children}</main>
        </div>
        <Toaster />
      </AccessProvider>
    </SessionProvider>
  )
}
