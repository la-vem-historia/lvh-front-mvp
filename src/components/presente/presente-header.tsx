import Link from 'next/link'

import Logo from '@/components/shadcn-studio/logo'

// Cabeçalho das páginas do presente: o logo leva de volta à landing
const PresenteHeader = () => (
  <header className='mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-6 max-md:h-17 max-md:py-0 sm:px-6 lg:px-8 print:hidden'>
    <Link href='/' className='w-fit'>
      <Logo className='[&_svg]:h-[2.125rem] max-md:[&_svg]:h-7' />
    </Link>
    {/* O cartão manda resgatar em /presente: quem chega com um código acha o caminho aqui */}
    <nav className='flex items-center gap-6 text-sm'>
      <Link href='/presente/resgatar' className='text-foreground underline underline-offset-4'>
        Resgatar presente
      </Link>
      {/* No celular não cabe ao lado do logo, e o logo já leva de volta ao site */}
      <Link href='/#presente' className='text-muted-foreground hover:text-foreground transition-colors max-sm:hidden'>
        Voltar ao site
      </Link>
    </nav>
  </header>
)

export default PresenteHeader
