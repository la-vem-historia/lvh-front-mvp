'use client'

import { useEffect, useState } from 'react'

import Link from 'next/link'
import {
  BookIcon,
  BookOpenIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleHelpIcon,
  CreditCardIcon,
  GiftIcon,
  HouseIcon,
  LogOutIcon,
  MessageCircleIcon,
  PlusIcon,
  SettingsIcon,
  UserIcon
} from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import Logo from '@/components/shadcn-studio/logo'
import Avatar from '@/components/app/avatar'
import { useRefreshUser, useUser } from '@/components/app/session'

import { getAnswers, getBooks, getChapters, isAnswered, setActiveBook, signOut } from '@/lib/lvh/api'
import { forgetAdmin, isAdmin } from '@/lib/lvh/equipe'
import { bookTitle } from '@/lib/lvh/livros'
import type { UserBook } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

// Menus do cabeçalho: o da foto, o do livro e a gaveta do celular usam os mesmos itens.
// No celular cada item tem 44px de altura, para o dedo
const menuClassName = 'min-w-56 rounded-2xl p-1.5'
const itemClassName = 'gap-2.5 rounded-xl px-3 py-2.5 text-sm max-md:py-3'
const separatorClassName = 'bg-border mx-1.5 my-1 h-px'

// Os livros da pessoa e a troca do livro aberto: usados pelo seletor do computador e pelo menu do celular
const useBooks = () => {
  const user = useUser()
  const refreshUser = useRefreshUser()
  const router = useRouter()
  const [books, setBooks] = useState<UserBook[]>([])

  useEffect(() => {
    getBooks().then(setBooks)
  }, [user])

  const open = async (id: string) => {
    if (id !== user.activeBook?.id) {
      await setActiveBook(id)
      await refreshUser()
    }

    router.push('/app')
  }

  return { books, open }
}

// Seletor do livro aberto: lista todos os livros, um embaixo do outro, com o aberto marcado, e cria outro.
// No celular ele mora no menu
const BookSelector = ({ active }: { active: boolean }) => {
  const user = useUser()
  const router = useRouter()
  const { books, open } = useBooks()

  if (!user.activeBook) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors duration-200 max-sm:hidden',
          alvoDeToqueClassName,
          active ? 'bg-moss text-cream' : 'bg-sand hover:bg-stone data-popup-open:bg-stone'
        )}
      >
        <BookIcon className='size-4 shrink-0' strokeWidth={1.75} aria-hidden='true' />
        <span className='truncate'>{bookTitle(user.activeBook)}</span>
        <ChevronDownIcon className='size-4 shrink-0 opacity-70' aria-hidden='true' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' sideOffset={8} className={menuClassName}>
        {books.map(book => (
          <DropdownMenuItem
            key={book.id}
            onClick={() => open(book.id)}
            className={cn(itemClassName, book.id === user.activeBook?.id && 'font-semibold')}
          >
            <CheckIcon className={cn('size-4', book.id !== user.activeBook?.id && 'invisible')} aria-hidden='true' />
            {bookTitle(book)}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator className='mx-1.5' />
        <DropdownMenuItem onClick={() => router.push('/app/livros/novo')} className={itemClassName}>
          <PlusIcon className='size-4' aria-hidden='true' />
          Criar outro livro
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Conta, assinatura e configurações: no menu da foto (computador) e na gaveta (celular)
const baseAccountLinks = [
  { label: 'Minha conta', href: '/app/conta', Icon: UserIcon },
  { label: 'Assinatura', href: '/app/assinatura', Icon: CreditCardIcon },
  { label: 'Configurações', href: '/app/configuracoes', Icon: SettingsIcon }
]

// Só para a equipe (a API confirma em GET /admin/me)
const adminLink = { label: 'Códigos de presente', href: '/app/equipe/presentes', Icon: GiftIcon }

const useAccountLinks = () => {
  const [admin, setAdmin] = useState(false)

  useEffect(() => {
    let active = true

    isAdmin().then(value => {
      if (active) setAdmin(value)
    })

    return () => {
      active = false
    }
  }, [])

  return admin ? [...baseAccountLinks, adminLink] : baseAccountLinks
}

// Ajuda: a central de dúvidas e o formulário de contato, numa aba nova, para quem está no meio do livro não sair dele
const AjudaConteudo = () => (
  <>
    <CircleHelpIcon className='size-4' aria-hidden='true' />
    Ajuda
    <ArrowUpRightIcon className='text-muted-foreground ml-auto size-3.5' aria-hidden='true' />
    <span className='sr-only'>(abre em uma nova aba)</span>
  </>
)

const useLeave = () => {
  const router = useRouter()

  return async () => {
    await signOut()
    forgetAdmin()
    router.replace('/entrar')
  }
}

// Foto da pessoa: abre a conta, as configurações e o sair. O perfil (Pai, Mãe…) fica aqui, discreto.
// No celular tudo isso mora na gaveta, que a foto abre
const AccountMenu = ({ active }: { active: boolean }) => {
  const user = useUser()
  const router = useRouter()
  const leave = useLeave()
  const accountLinks = useAccountLinks()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Menu da conta, ${user.name}`}
        className={cn(
          'flex size-10 cursor-pointer items-center justify-center rounded-full transition-[box-shadow] duration-200 max-sm:hidden',
          alvoDeToqueClassName,
          active
            ? 'ring-moss ring-2 ring-offset-2 ring-offset-[var(--background)]'
            : 'hover:ring-stone data-popup-open:ring-stone hover:ring-4 data-popup-open:ring-4'
        )}
      >
        <Avatar user={user} className='bg-stone size-10' />
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' sideOffset={8} className={menuClassName}>
        <div className='flex flex-col px-3 py-2'>
          <span className='text-sm font-medium'>{user.name}</span>
          {user.profile && <span className='text-muted-foreground text-xs'>Perfil: {user.profile}</span>}
        </div>
        <DropdownMenuSeparator className='mx-1.5' />
        {accountLinks.map(({ label, href, Icon }) => (
          <DropdownMenuItem key={href} onClick={() => router.push(href)} className={itemClassName}>
            <Icon className='size-4' aria-hidden='true' />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem render={<a href='/ajuda' target='_blank' rel='noopener' />} className={itemClassName}>
          <AjudaConteudo />
        </DropdownMenuItem>
        <DropdownMenuSeparator className='mx-1.5' />
        <DropdownMenuItem onClick={leave} className={itemClassName}>
          <LogOutIcon className='size-4' aria-hidden='true' />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Os três lugares do livro: o painel, onde se escreve e o que está sendo construído.
// Perguntas leva direto à próxima pergunta sem resposta, para continuar de onde parou
const useViews = (pathname: string) => {
  const user = useUser()
  const [nextQuestionId, setNextQuestionId] = useState<number | null>(null)

  // Recalcula a cada troca de página: depois de responder, a próxima já é outra
  useEffect(() => {
    Promise.all([getChapters(user), getAnswers()]).then(([chapters, answers]) => {
      const next = chapters.flatMap(chapter => chapter.questions).find(question => !isAnswered(answers[question.id]))

      setNextQuestionId(next?.id ?? null)
    })
  }, [user, pathname])

  const views = [
    { label: 'Início', href: '/app', Icon: HouseIcon, active: pathname === '/app' },
    {
      label: 'Perguntas',
      href: nextQuestionId ? `/app/pergunta/${nextQuestionId}` : '/app',
      Icon: MessageCircleIcon,
      active: pathname.startsWith('/app/pergunta')
    },
    {
      label: 'Livro',
      href: '/app/livro',
      Icon: BookOpenIcon,
      active: pathname === '/app/livro' || pathname.startsWith('/app/livro/')
    }
  ]

  return views
}

// No computador, as três visões numa pill só, no meio do cabeçalho
const Views = ({ pathname, className }: { pathname: string; className?: string }) => {
  const views = useViews(pathname)

  return (
    <nav aria-label='Principal' className={cn('bg-sand flex rounded-full p-1', className)}>
      {views.map(({ label, href, Icon, active }) => (
        <Link
          key={label}
          href={href}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors duration-200',
            alvoDeToqueClassName,
            active ? 'bg-moss text-cream' : 'text-foreground/75 hover:text-foreground hover:bg-stone'
          )}
        >
          <Icon className='size-4' strokeWidth={1.75} aria-hidden='true' />
          {label}
        </Link>
      ))}
    </nav>
  )
}

// Menu do celular: tudo numa gaveta que sai da direita, como a da landing. Quem é, as três visões,
// a conta, o livro aberto e o sair. A foto, sozinha no canto, abre a gaveta
const MobileMenu = ({ pathname }: { pathname: string }) => {
  const user = useUser()
  const router = useRouter()
  const views = useViews(pathname)
  const { books, open } = useBooks()
  const leave = useLeave()
  const accountLinks = useAccountLinks()
  const [isOpen, setOpen] = useState(false)

  // Os itens são os mesmos do menu da foto: letra de 14px, ícone de 16px, a linha atual realçada
  const rowClassName = cn(
    itemClassName,
    'hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-center text-left outline-none transition-colors focus-visible:bg-accent'
  )

  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={`Abrir o menu, ${user.name}`}
        className='flex size-11 cursor-pointer items-center justify-center rounded-full sm:hidden'
      >
        <Avatar user={user} className='bg-stone size-11' />
      </SheetTrigger>
      <SheetContent side='right' className='w-75 gap-0 p-0'>
        <SheetHeader className='p-4 pl-4.5'>
          <SheetTitle className='sr-only'>Menu</SheetTitle>
          <SheetDescription hidden />
          <Link href='/app' onClick={() => setOpen(false)} className='self-start'>
            <Logo className='[&_svg]:h-7' />
          </Link>
        </SheetHeader>
        <div className='flex flex-col gap-1 overflow-y-auto p-1.5 pb-6'>
          <div className='flex items-center gap-3 px-3 py-2'>
            <Avatar user={user} className='bg-stone size-10' />
            <div className='flex min-w-0 flex-col'>
              <span className='truncate text-sm font-medium'>{user.name}</span>
              {user.profile && <span className='text-muted-foreground text-xs'>Perfil: {user.profile}</span>}
            </div>
          </div>
          <div aria-hidden='true' className={separatorClassName} />

          {/* As três visões em pílulas, como as do computador: a atual em verde, com a letra creme */}
          <nav aria-label='Principal' className='flex flex-col p-1'>
            {views.map(({ label, href, Icon, active }) => (
              <Link
                key={label}
                href={href}
                aria-current={active ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium outline-none transition-colors duration-200',
                  active ? 'bg-moss text-cream' : 'hover:bg-accent focus-visible:bg-accent'
                )}
              >
                <Icon className='size-4' strokeWidth={1.75} aria-hidden='true' />
                {label}
              </Link>
            ))}
          </nav>
          <div aria-hidden='true' className={separatorClassName} />

          <nav aria-label='Conta' className='flex flex-col'>
            {accountLinks.map(({ label, href, Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn(rowClassName, pathname === href && 'bg-accent text-accent-foreground font-semibold')}
              >
                <Icon className='size-4' aria-hidden='true' />
                {label}
              </Link>
            ))}
            <a href='/ajuda' target='_blank' rel='noopener' onClick={() => setOpen(false)} className={rowClassName}>
              <AjudaConteudo />
            </a>
          </nav>

          {user.activeBook && (
            <>
              <div aria-hidden='true' className={separatorClassName} />
              <section aria-label='Livro aberto' className='flex flex-col'>
                {books.map(book => {
                  const current = book.id === user.activeBook?.id

                  return (
                    <button
                      key={book.id}
                      type='button'
                      aria-current={current ? 'true' : undefined}
                      onClick={() => {
                        setOpen(false)
                        open(book.id)
                      }}
                      className={cn(rowClassName, current && 'font-semibold')}
                    >
                      <CheckIcon className={cn('size-4', !current && 'invisible')} aria-hidden='true' />
                      <span className='truncate'>{bookTitle(book)}</span>
                    </button>
                  )
                })}
                <button
                  type='button'
                  onClick={() => {
                    setOpen(false)
                    router.push('/app/livros/novo')
                  }}
                  className={rowClassName}
                >
                  <PlusIcon className='size-4' aria-hidden='true' />
                  Criar outro livro
                </button>
              </section>
            </>
          )}

          <div aria-hidden='true' className={separatorClassName} />
          <button type='button' onClick={leave} className={rowClassName}>
            <LogOutIcon className='size-4' aria-hidden='true' />
            Sair
          </button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

const AppHeader = () => {
  const pathname = usePathname()

  // Escrevendo, o cabeçalho vira modo foco: só as duas visões, sem logo, livro nem conta
  const focus = pathname.startsWith('/app/pergunta')
  const account = pathname === '/app/conta' || pathname === '/app/configuracoes' || pathname === '/app/assinatura'

  // A tela cheia da pergunta é só para escrever: quem sai das perguntas (Capítulos, Livro) volta à janela normal.
  // A leitura do livro tem a própria tela cheia, sem a marca data-escrita, e não é afetada
  useEffect(() => {
    if (focus || document.documentElement.dataset.escrita === undefined) return

    delete document.documentElement.dataset.escrita
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [focus])

  // No onboarding (conta nova e novo livro) não há cabeçalho: nada ali é clicável ainda, e o foco fica nos passos
  if (pathname === '/app/boas-vindas' || pathname === '/app/livros/novo') return null

  return (
    // Mesma barra da landing: creme translúcido com desfoque e logo grande.
    // No celular é uma linha só, em todas as telas: o logo à esquerda e a foto à direita.
    // A foto abre a gaveta com as visões, o livro aberto e a conta
    // Na tela cheia da pergunta, o cabeçalho some e fica só a escrita
    <header className='bg-background/85 sticky top-0 z-50 backdrop-blur print:hidden [:root[data-escrita]:fullscreen_&]:hidden'>
      <div className='mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:grid sm:h-20 sm:grid-cols-[1fr_auto_1fr] sm:py-0 sm:px-6 lg:px-8'>
        {focus ? (
          <>
            <span className='max-sm:hidden' />
            <Link href='/app' className='w-fit shrink-0 max-sm:flex-1 sm:hidden'>
              <Logo className='[&_svg]:h-7' />
            </Link>
          </>
        ) : (
          <Link href='/app' className='w-fit shrink-0 max-sm:flex-1'>
            <Logo className='[&_svg]:h-7 sm:[&_svg]:h-[2.125rem]' />
          </Link>
        )}

        <Views pathname={pathname} className='max-sm:hidden' />

        {focus ? (
          <>
            <span className='max-sm:hidden' />
            <div className='flex items-center gap-2 sm:hidden'>
              <MobileMenu pathname={pathname} />
            </div>
          </>
        ) : (
          // O livro aberto fica junto da foto: os dois dizem "de quem" e "o quê" é o que está na tela
          <div className='flex min-w-0 items-center justify-end gap-2'>
            <BookSelector active={pathname.startsWith('/app/livros')} />
            <AccountMenu active={account} />
            <MobileMenu pathname={pathname} />
          </div>
        )}
      </div>
    </header>
  )
}

export default AppHeader
