'use client'

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { TriangleAlertIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import Avatar from '@/components/app/avatar'
import Section from '@/components/app/section'
import { useUpdateUser, useUser } from '@/components/app/session'
import { AppleIcon, FacebookIcon, GoogleIcon } from '@/components/app/social-icons'
import { pageTitleClassName, textLinkClassName } from '@/components/app/page-heading'

import { AvisoTravado } from '@/components/app/assinatura/trava-edicao'
import { useEditLocked } from '@/components/app/assinatura/acesso'

import { changeProfile, countAnswersLostOnRoleChange, signOut, type LoginProvider } from '@/lib/lvh/api'
import { resizeImage } from '@/lib/lvh/media'
import { cn } from '@/lib/utils'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'

// Papéis disponíveis, com a mesma cor do card escolhido no onboarding
const roles = [
  { value: 'Pai', hint: 'As perguntas falam com você como pai.', card: 'bg-olive text-cream', topic: 'paternidade', grand: false },
  { value: 'Mãe', hint: 'As perguntas falam com você como mãe.', card: 'bg-lilac text-foreground', topic: 'maternidade', grand: false },
  { value: 'Avô', hint: 'As perguntas falam com você como avô.', card: 'bg-moss text-cream', topic: 'avós', grand: true },
  { value: 'Avó', hint: 'As perguntas falam com você como avó.', card: 'bg-clay text-cream', topic: 'avós', grand: true }
]

// Perfil: foto (salva na hora) e o nome que aparece no app
const Perfil = () => {
  const user = useUser()
  const updateUser = useUpdateUser()
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    event.target.value = ''
    if (!file) return

    try {
      await updateUser({ avatar: await resizeImage(file, 400, 0.85) })
      setError(null)
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  const [name, setName] = useState(user.name)
  // O botão de salvar só existe quando há um nome novo de verdade
  const changed = name.trim() !== '' && name.trim() !== user.name

  const handleName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!changed) return
    await updateUser({ name: name.trim() })
    setName(name.trim())
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div className='flex flex-col gap-8 max-md:gap-6'>
      <div className='flex items-center gap-5'>
        <Avatar user={user} className='size-20 text-2xl max-md:size-16 max-md:text-xl' />
        <div className='flex flex-col items-start gap-2'>
          <Button type='button' variant='outline' size='md' onClick={() => fileInput.current?.click()}>
            {user.avatar || user.socialAvatar ? 'Trocar foto' : 'Enviar foto'}
          </Button>
          {/* Tirar a foto enviada volta para a da conta Google, quando houver */}
          {user.avatar && (
            <button
              type='button'
              onClick={() => updateUser({ avatar: undefined })}
              className='text-muted-foreground hover:text-destructive cursor-pointer text-xs underline underline-offset-4'
            >
              {user.socialAvatar ? 'Usar a foto do Google' : 'Remover foto'}
            </button>
          )}
          <input
            ref={fileInput}
            type='file'
            accept='image/*'
            onChange={upload}
            className='hidden'
            aria-label='Escolher foto de perfil'
          />
        </div>
      </div>
      {error && <p className='text-destructive text-sm'>{error}</p>}

      <form onSubmit={handleName} className='flex flex-col gap-2'>
        <Label htmlFor='conta-nome'>Nome</Label>
        <div className='flex items-center'>
          <Input
            id='conta-nome'
            name='name'
            autoComplete='given-name'
            value={name}
            onChange={event => setName(event.target.value)}
            required
            className='min-w-0 flex-1'
          />
          {/* O campo encolhe aos poucos para dar lugar ao botão; a folga em volta deixa a sombra inteira */}
          <AnimatePresence initial={false}>
            {changed && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 'auto', opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
                className='-my-6 -mr-4 shrink-0 overflow-hidden py-6 pr-4'
              >
                <Button type='submit' variant='honey' size='lg' className='ml-3 px-7'>
                  Salvar
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {/* No celular o "Nome salvo" não reserva altura: aparece no espaço que já existe antes da próxima seção */}
        <span
          role='status'
          className='text-muted-foreground min-h-5 text-sm max-md:-mt-2 max-md:h-0 max-md:min-h-0 max-md:translate-y-1 max-md:overflow-visible'
        >
          {saved ? 'Nome salvo' : ''}
        </span>
      </form>
    </div>
  )
}

// Papel: mostra o atual e só troca depois de um aviso claro sobre as respostas que se perdem
const Papel = () => {
  const user = useUser()
  const [choosing, setChoosing] = useState(false)
  const [target, setTarget] = useState<string | null>(null)
  const [lostCount, setLostCount] = useState(0)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const locked = useEditLocked()
  const current = roles.find(role => role.value === user.profile)
  // Troca só dentro da mesma geração: virar avô num livro para o filho mudaria quem recebe
  const others = roles.filter(role => role.value !== user.profile && role.grand === current?.grand)

  // Quantas respostas saem do livro com o papel escolhido: depende do papel de destino
  useEffect(() => {
    if (!target) return

    let active = true

    countAnswersLostOnRoleChange(user.profile, target).then(count => {
      if (active) setLostCount(count)
    })

    return () => {
      active = false
    }
  }, [user.profile, target])

  const cancel = () => {
    setChoosing(false)
    setTarget(null)
  }

  const confirm = async () => {
    if (!target) return

    setPending(true)
    setError(null)

    try {
      await changeProfile(target)
      // A sessão guarda o usuário em memória: recarrega para todo o app ver o papel novo
      window.location.reload()
    } catch (reason) {
      setError((reason as Error).message)
      setPending(false)
    }
  }

  return (
    <div className='flex flex-col gap-5'>
      {/* Discreto de propósito: trocar de papel é exceção (quem errou no onboarding), não algo do dia a dia */}
      {current && (
        <div className='flex flex-col gap-1'>
          <p className='flex flex-wrap items-center gap-2 text-base'>
            Neste livro, você conta a história como
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', current.card)}>{current.value}</span>
          </p>
          <p className='text-muted-foreground text-sm'>{current.hint}</p>
        </div>
      )}

      {locked && <AvisoTravado>O livro está fechado para edição, então o papel não pode ser trocado agora.</AvisoTravado>}

      {!choosing && !locked && (
        <button
          type='button'
          onClick={() => setChoosing(true)}
          className={cn(textLinkClassName, 'w-fit')}
        >
          Escolhi o papel errado. E agora?
        </button>
      )}

      {choosing && !locked && (
        <div className='border-border flex flex-col gap-5 rounded-2xl border p-6 max-md:p-5'>
          <div className='flex flex-col gap-3'>
            <span className='text-sm font-medium'>Contar como</span>
            <div className='flex flex-wrap gap-2'>
              {others.map(role => (
                <button
                  key={role.value}
                  type='button'
                  aria-pressed={target === role.value}
                  onClick={() => setTarget(role.value)}
                  className={cn(
                    'cursor-pointer rounded-full border px-5 py-2 text-sm transition-colors',
                    target === role.value
                      ? 'bg-moss text-cream border-moss'
                      : 'border-border hover:border-foreground/40'
                  )}
                >
                  {role.value}
                </button>
              ))}
            </div>
          </div>

          {target && (
            <div role='alert' className='bg-sand flex gap-3 rounded-2xl p-4 text-sm text-pretty'>
              <TriangleAlertIcon className='text-clay mt-0.5 size-4 shrink-0' aria-hidden='true' />
              {lostCount > 0 ? (
                <p>
                  Você já respondeu {lostCount}{' '}
                  {lostCount === 1 ? 'pergunta que só existe' : 'perguntas que só existem'} para{' '}
                  {user.profile?.toLowerCase()}.{' '}
                  <strong className='font-medium'>
                    Ao trocar para {target.toLowerCase()},{' '}
                    {lostCount === 1 ? 'essa resposta será apagada' : 'essas respostas serão apagadas'}
                  </strong>{' '}
                  e as perguntas de {target.toLowerCase()} entram no lugar. Isso não pode ser desfeito. As outras
                  respostas continuam no livro.
                </p>
              ) : (
                // Mesmo sem respostas desse tipo agora, a regra vale: o aviso nunca promete que nada se perde
                <p>
                  As perguntas passam a falar com você como {target.toLowerCase()}, e algumas perguntas mudam.{' '}
                  <strong className='font-medium'>
                    Perguntas que só existem para {user.profile?.toLowerCase()}
                    {current && `, como as de ${current.topic},`} saem do seu livro, junto com as respostas.
                  </strong>{' '}
                  Isso não pode ser desfeito.
                </p>
              )}
            </div>
          )}

          <div className='flex flex-wrap items-center gap-4'>
            <Button
              type='button'
              size='cta'
              variant={lostCount > 0 ? 'destructive' : 'default'}
              disabled={!target || pending}
              onClick={confirm}
              className='w-fit'
            >
              {target ? `Trocar para ${target.toLowerCase()}` : 'Escolha um papel'}
            </Button>
            <button
              type='button'
              onClick={cancel}
              className={textLinkClassName}
            >
              Cancelar
            </button>
            {error && (
              <p role='alert' className='text-destructive text-sm'>
                {error}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

const providers = [
  { provider: 'google', label: 'Google', Icon: GoogleIcon },
  { provider: 'apple', label: 'Apple', Icon: AppleIcon },
  { provider: 'facebook', label: 'Facebook', Icon: FacebookIcon }
] satisfies { provider: LoginProvider; label: string; Icon: typeof GoogleIcon }[]

// Login: o e-mail da conta (entra por código) e as contas sociais conectadas
const Login = () => {
  const user = useUser()
  const updateUser = useUpdateUser()
  const connected = user.providers ?? []

  // Protótipo: conectar só marca a conta; o OAuth de verdade vem com o backend
  const toggle = (provider: LoginProvider) =>
    updateUser({
      providers: connected.includes(provider) ? connected.filter(item => item !== provider) : [...connected, provider]
    })

  return (
    <div className='flex flex-col gap-8 max-md:gap-6'>
      <div className='flex flex-col gap-2'>
        <Label htmlFor='conta-email'>E-mail</Label>
        <Input id='conta-email' value={user.email} readOnly disabled />
        <p className='text-muted-foreground text-xs'>Você entra com um código que enviamos para este e-mail.</p>
      </div>

      <div className='flex flex-col gap-3'>
        <span className='text-sm font-medium'>Contas conectadas</span>
        <ul className='border-border flex flex-col rounded-2xl border'>
          {providers.map(({ provider, label, Icon }) => {
            const isConnected = connected.includes(provider)

            return (
              <li
                key={provider}
                className='border-border flex items-center justify-between gap-4 border-t px-5 py-4 first:border-t-0 max-md:px-4 max-md:py-3'
              >
                <span className='flex items-center gap-3 text-sm font-medium'>
                  <Icon className='size-5' />
                  {label}
                  {isConnected && <span className='text-muted-foreground font-normal'>· Conectada</span>}
                </span>
                <Button
                  type='button'
                  variant='outline'
                  size='md'
                  className={cn(isConnected && 'border-border text-muted-foreground')}
                  onClick={() => toggle(provider)}
                >
                  {isConnected ? 'Desconectar' : 'Conectar'}
                </Button>
              </li>
            )
          })}
        </ul>
        <p className='text-muted-foreground text-xs'>
          Conectar deixa você entrar com um clique. Protótipo: nada sai do seu navegador.
        </p>
      </div>
    </div>
  )
}

const SairDaConta = () => {
  const router = useRouter()

  const handleSignOut = async () => {
    await signOut()
    router.replace('/entrar')
  }

  return (
    <Button type='button' variant='outline' size='cta' className='w-fit' onClick={handleSignOut}>
      Sair da conta
    </Button>
  )
}

// Capa, nome na capa e dedicatória ficam na página do livro, em Personalizar
const MinhaConta = () => (
  <div className='mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-10 max-md:gap-8 max-md:py-8 sm:px-6 lg:px-16 lg:py-16'>
    <h1 className={pageTitleClassName}>Minha conta</h1>

    <Section title='Perfil' description='A sua foto e o seu nome, como aparecem no app.'>
      <Perfil />
    </Section>

    <Section
      title='Quem conta a história'
      description='Escolhido ao criar o livro aberto agora. Define como as perguntas falam com você.'
    >
      <Papel />
    </Section>

    <Section title='Meus livros' description='Os livros que você escreve, um para cada pessoa.'>
      <Link href='/app/livros' className={cn('w-fit text-base underline underline-offset-4', alvoDeToqueClassName)}>
        Ver meus livros
      </Link>
    </Section>

    <Section title='Assinatura' description='O seu plano, quanto custa, o presente e o cartão.'>
      <Link href='/app/assinatura' className={cn('w-fit text-base underline underline-offset-4', alvoDeToqueClassName)}>
        Ver assinatura
      </Link>
    </Section>

    <Section title='Login' description='Como você entra na sua conta.'>
      <Login />
    </Section>

    <Section title='Sair' description='Você pode voltar quando quiser. O que você escreveu fica guardado.'>
      <SairDaConta />
    </Section>
  </div>
)

export default MinhaConta
