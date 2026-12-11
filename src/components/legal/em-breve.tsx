import Link from 'next/link'

import Logo from '@/components/shadcn-studio/logo'
import { pageTitleClassName, textLinkClassName } from '@/components/app/page-heading'

const email = 'ola@lavemhistoria.com.br'

// Página legal ainda sem o texto final: o texto está em revisão jurídica
export function PaginaLegalEmBreve({ titulo }: { titulo: string }) {
  return (
    <div className='flex min-h-svh flex-col'>
      <header>
        <div className='mx-auto flex h-20 max-w-7xl items-center px-4 sm:px-6 lg:px-8'>
          <Link href='/'>
            <Logo className='[&_svg]:h-[2.125rem]' />
          </Link>
        </div>
      </header>
      <main className='mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16 sm:px-6'>
        <h1 className={pageTitleClassName}>{titulo}</h1>
        <p className='text-2xl font-heading'>Em breve.</p>
        <p className='text-muted-foreground max-w-xl text-base text-pretty'>
          Estamos terminando este texto. Enquanto isso, se tiver qualquer dúvida sobre os seus dados ou sobre o serviço,
          escreva para{' '}
          <a href={`mailto:${email}`} className={textLinkClassName}>
            {email}
          </a>
          .
        </p>
        <Link href='/' className={textLinkClassName}>
          Voltar para o início
        </Link>
      </main>
    </div>
  )
}
