import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'

import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'
import { cn } from '@/lib/utils'

// Saída das telas sem o cabeçalho do app (Novo livro): leva de volta à home do livro aberto.
// Vai para /app e não usa o "voltar" do navegador, que fica sem destino quando a página foi aberta direto
const VoltarAoInicio = ({ className }: { className?: string }) => (
  <Link
    href='/app'
    className={cn(
      'text-muted-foreground hover:text-foreground flex w-fit items-center gap-2 text-sm transition-colors',
      alvoDeToqueClassName,
      className
    )}
  >
    <ArrowLeftIcon className='size-4' aria-hidden='true' />
    Início
  </Link>
)

export default VoltarAoInicio
