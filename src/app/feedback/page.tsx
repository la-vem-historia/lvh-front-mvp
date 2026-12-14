import type { Metadata } from 'next'
import Link from 'next/link'

import FeedbackForm from '@/components/feedback/feedback-form'
import { eyebrowClassName, pageTitleClassName } from '@/components/app/page-heading'
import Logo from '@/components/shadcn-studio/logo'

export const metadata: Metadata = {
  title: 'Mande sua opinião | Lá Vem História',
  description: 'Escreva, grave um áudio ou mande um print. Chega direto para a equipe do Lá Vem História.',
  robots: { index: false }
}

// Página de feedback dos primeiros testadores, da família e dos amigos e dos influenciadores convidados.
// Fica fora de /app de propósito: abre sem login, por um link curto (lavemhistoria.com.br/feedback).
// Parâmetros opcionais no link: ?de=/app/pergunta/12 (a tela de onde a pessoa veio) e ?origem=beta (quem convidou)
export default function FeedbackPage() {
  return (
    <div className='flex min-h-svh flex-col'>
      <header>
        <div className='mx-auto flex h-20 max-w-7xl items-center px-4 sm:px-6 lg:px-8'>
          <Link href='/'>
            <Logo className='[&_svg]:h-[2.125rem]' />
          </Link>
        </div>
      </header>
      <main className='mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 pt-6 pb-16 sm:px-6 sm:pt-10'>
        <div className='flex flex-col gap-4'>
          <p className={eyebrowClassName}>Sua opinião</p>
          <h1 className={pageTitleClassName}>Conte o que você achou.</h1>
          <p className='text-muted-foreground max-w-xl text-base text-pretty'>
            Pode escrever, gravar um áudio ou mandar um print. Vale elogio, ideia, dúvida ou algo que não funcionou.
            Tudo chega direto para a equipe.
          </p>
        </div>
        <FeedbackForm />
      </main>
    </div>
  )
}
