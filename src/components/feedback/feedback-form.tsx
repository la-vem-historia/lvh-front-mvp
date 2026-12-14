'use client'

import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, DragEvent, FormEvent } from 'react'

import Link from 'next/link'

import { CircleCheckIcon, ImagePlusIcon, MicIcon, SquareIcon, Trash2Icon, XIcon } from 'lucide-react'

import { textLinkClassName } from '@/components/app/page-heading'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { PhotoError, formatSeconds, preparePhoto } from '@/lib/lvh/media'
import { alvoDeToqueClassName } from '@/lib/alvo-de-toque'
import { cn } from '@/lib/utils'

// Formulário de feedback: texto, imagens e um áudio, tudo opcional, desde que venha ao menos um.
// Manda para /api/feedback, que entrega por e-mail para a equipe. Aparece na página /feedback e no fim da Ajuda

// A Vercel recusa corpos acima de 4,5 MB: as fotos são reduzidas e o áudio é gravado leve para caber com folga
const MAX_TOTAL_BYTES = 4_000_000
const MAX_IMAGES = 4
const MAX_AUDIO_SECONDS = 180
const MAX_MESSAGE = 5000

const KINDS = [
  { value: 'duvida', label: 'Tenho uma dúvida' },
  { value: 'problema', label: 'Algo não funcionou' },
  { value: 'ideia', label: 'Tenho uma ideia' },
  { value: 'elogio', label: 'Gostei de algo' },
  { value: 'outro', label: 'Outra coisa' }
] as const

type Kind = (typeof KINDS)[number]['value']

type Picture = { id: string; blob: Blob; url: string }

type Recording = { blob: Blob; url: string; seconds: number }

// A conta de quem já entrou no app fica no navegador: dá para preencher nome e e-mail sem perguntar de novo
const savedUser = (): { name?: string; email?: string } => {
  try {
    return JSON.parse(window.localStorage.getItem('lvh:user') ?? 'null') ?? {}
  } catch {
    return {}
  }
}

// Formato que o navegador sabe gravar: Chrome e Android gravam webm, Safari grava mp4
const recorderMimeType = () =>
  ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported?.(type)) ?? ''

const extensionFor = (type: string) => (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm')

// Gravador próprio, mais leve que o do app (32 kbps): três minutos de voz ficam com menos de 1 MB
function useFeedbackRecorder(onDone: (recording: Recording) => void) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const onDoneRef = useRef(onDone)

  useEffect(() => {
    onDoneRef.current = onDone
  })

  useEffect(
    () => () => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    },
    []
  )

  const start = async () => {
    setError(null)

    if (!('MediaRecorder' in window) || !navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador não grava áudio. Você pode escrever ou mandar um print.')

      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = recorderMimeType()
      const recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32_000 })
      const chunks: Blob[] = []
      const startedAt = Date.now()

      const timer = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000)

        setSeconds(elapsed)
        if (elapsed >= MAX_AUDIO_SECONDS && recorder.state === 'recording') recorder.stop()
      }, 250)

      recorder.ondataavailable = event => chunks.push(event.data)
      recorder.onstop = () => {
        window.clearInterval(timer)
        stream.getTracks().forEach(track => track.stop())
        setRecording(false)

        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })

        onDoneRef.current({
          blob,
          url: URL.createObjectURL(blob),
          seconds: Math.max(1, Math.round((Date.now() - startedAt) / 1000))
        })
      }

      recorderRef.current = recorder
      recorder.start()
      setSeconds(0)
      setRecording(true)
    } catch {
      setError('Não foi possível usar o microfone. Confira a permissão do navegador.')
    }
  }

  const stop = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  return { recording, seconds, error, start, stop }
}

// A mesma preparação das fotos das respostas: JPEG de até 1600 px e 2 MB, sem os metadados do arquivo (EXIF),
// inclusive a localização de onde a foto foi tirada. Se não der, devolve o motivo para mostrar à pessoa
const shrinkImage = async (file: File): Promise<Blob | string> => {
  try {
    const { dataUrl } = await preparePhoto(file)

    return await (await fetch(dataUrl)).blob()
  } catch (reason) {
    return reason instanceof PhotoError ? reason.message : 'Uma das imagens não abriu. Tente um print ou outra foto.'
  }
}

// HEIC às vezes chega sem tipo: vale pelo nome do arquivo
const looksLikeImage = (file: File) =>
  file.type.startsWith('image/') || (file.type === '' && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name))

type FeedbackFormProps = {
  // Dentro da página de Ajuda: já começa em "Tenho uma dúvida", conta de onde veio e não leva a pessoa para outra página
  naAjuda?: boolean
}

const FeedbackForm = ({ naAjuda = false }: FeedbackFormProps) => {
  const initialKind: Kind | null = naAjuda ? 'duvida' : null
  const [kind, setKind] = useState<Kind | null>(initialKind)
  const [message, setMessage] = useState('')
  const [pictures, setPictures] = useState<Picture[]>([])
  const [audio, setAudio] = useState<Recording | null>(null)
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const urlsRef = useRef<string[]>([])
  const sentRef = useRef<HTMLDivElement>(null)

  const recorder = useFeedbackRecorder(recording => {
    urlsRef.current.push(recording.url)
    setAudio(recording)
  })

  // Preenche nome e e-mail de quem já entrou no app. Direto no campo, sem estado: o servidor não conhece o navegador
  useEffect(() => {
    const user = savedUser()

    if (nameRef.current && !nameRef.current.value && user.name) nameRef.current.value = user.name
    if (emailRef.current && !emailRef.current.value && user.email) emailRef.current.value = user.email
  }, [status])

  // Na Ajuda o formulário fica no fim da página: a confirmação aparece onde ele estava, sem pular para o topo
  useEffect(() => {
    if (status === 'sent' && naAjuda) sentRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [status, naAjuda])

  // Libera as prévias das imagens e do áudio quando a página fecha
  useEffect(() => () => urlsRef.current.forEach(url => URL.revokeObjectURL(url)), [])

  const addImages = async (files: File[]) => {
    const images = files.filter(looksLikeImage)

    if (!images.length) return

    setError(null)

    const room = MAX_IMAGES - pictures.length

    if (room <= 0) {
      setError(`Cabem até ${MAX_IMAGES} imagens.`)

      return
    }

    if (images.length > room) setError(`Cabem até ${MAX_IMAGES} imagens. Ficaram as primeiras.`)

    const shrunk = await Promise.all(images.slice(0, room).map(shrinkImage))
    const failure = shrunk.find((result): result is string => typeof result === 'string')
    const added = shrunk
      .filter((result): result is Blob => typeof result !== 'string')
      .map(blob => {
        const url = URL.createObjectURL(blob)

        urlsRef.current.push(url)

        return { id: url, blob, url }
      })

    if (failure) setError(failure)

    setPictures(current => [...current, ...added].slice(0, MAX_IMAGES))
  }

  const removePicture = (id: string) => setPictures(current => current.filter(picture => picture.id !== id))

  // Colar um print (Ctrl+V / Cmd+V) direto na caixa de texto
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files)

    if (files.some(looksLikeImage)) {
      event.preventDefault()
      void addImages(files)
    }
  }

  const handleDrop = (event: DragEvent<HTMLFormElement>) => {
    event.preventDefault()
    setDragging(false)
    void addImages(Array.from(event.dataTransfer.files))
  }

  const reset = () => {
    setKind(initialKind)
    setMessage('')
    setPictures([])
    setAudio(null)
    setError(null)
    setStatus('idle')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)

    if (recorder.recording) {
      setError('Pare a gravação antes de enviar.')

      return
    }

    if (!message.trim() && !pictures.length && !audio) {
      setError('Escreva algo, grave um áudio ou anexe uma imagem.')

      return
    }

    const total = pictures.reduce((sum, picture) => sum + picture.blob.size, 0) + (audio?.blob.size ?? 0)

    if (total > MAX_TOTAL_BYTES) {
      setError('Ficou pesado demais para enviar. Tire uma imagem ou grave um áudio mais curto.')

      return
    }

    const form = new FormData(event.currentTarget)
    const params = new URLSearchParams(window.location.search)

    form.set('message', message.trim())
    if (kind) form.set('kind', kind)
    form.set('page', params.get('de') ?? (document.referrer.startsWith(window.location.origin) ? new URL(document.referrer).pathname : ''))
    form.set('origin', naAjuda ? 'ajuda' : (params.get('origem') ?? params.get('utm_source') ?? ''))
    form.set('screen', `${window.innerWidth}×${window.innerHeight}`)
    pictures.forEach((picture, index) => form.append('images', picture.blob, `imagem-${index + 1}.jpg`))
    if (audio) {
      form.set('audio', audio.blob, `audio.${extensionFor(audio.blob.type)}`)
      form.set('audioSeconds', String(audio.seconds))
    }

    setStatus('sending')

    try {
      const response = await fetch('/api/feedback', { method: 'POST', body: form })

      if (!response.ok) {
        const body = await response.json().catch(() => null)

        throw new Error(body?.error ?? 'Não conseguimos enviar agora. Tente de novo em instantes.')
      }

      setStatus('sent')
      if (!naAjuda) window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (reason) {
      setError((reason as Error).message)
      setStatus('idle')
    }
  }

  if (status === 'sent') {
    const back = new URLSearchParams(window.location.search).get('de')

    return (
      <div ref={sentRef} role='status' className='bg-paper flex flex-col gap-6 rounded-3xl p-6 sm:p-8'>
        <div className='flex items-start gap-3'>
          <CircleCheckIcon aria-hidden='true' className='fill-moss text-cream mt-1 size-7 shrink-0' />
          <div className='flex flex-col gap-1'>
            <p className='font-heading text-2xl'>Recebemos. Muito obrigado!</p>
            <p className='text-muted-foreground text-base text-pretty'>
              {kind === 'duvida'
                ? 'A equipe lê cada mensagem, e a resposta chega no seu e-mail.'
                : 'A equipe lê cada mensagem. Se você deixou o e-mail, a resposta chega por lá.'}
            </p>
          </div>
        </div>
        <div className='flex flex-wrap items-center gap-4'>
          {naAjuda ? null : back?.startsWith('/') && !back.startsWith('//') ? (
            <Button render={<Link href={back} />} nativeButton={false} variant='honey' size='cta'>
              Voltar para onde eu estava
            </Button>
          ) : (
            <Button render={<Link href='/' />} nativeButton={false} variant='honey' size='cta'>
              Ir para o início
            </Button>
          )}
          <button type='button' onClick={reset} className={textLinkClassName}>
            Mandar outra mensagem
          </button>
        </div>
      </div>
    )
  }

  const sending = status === 'sending'

  return (
    <form
      onSubmit={handleSubmit}
      onDragOver={event => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className='flex flex-col gap-8'
    >
      <fieldset className='flex flex-col gap-3'>
        <legend className='mb-3 text-sm font-medium'>
          Sobre o quê? <span className='text-muted-foreground font-normal'>(opcional)</span>
        </legend>
        <div className='flex flex-wrap gap-2'>
          {KINDS.map(option => (
            <button
              key={option.value}
              type='button'
              aria-pressed={kind === option.value}
              onClick={() => setKind(current => (current === option.value ? null : option.value))}
              className={cn(
                `border-input hover:border-moss cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors ${alvoDeToqueClassName}`,
                kind === option.value && 'border-moss bg-moss text-cream hover:border-moss'
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>

      <div className='flex flex-col gap-3'>
        <Label htmlFor='feedback-mensagem'>Sua mensagem</Label>
        <Textarea
          id='feedback-mensagem'
          value={message}
          onChange={event => setMessage(event.target.value)}
          onPaste={handlePaste}
          maxLength={MAX_MESSAGE}
          rows={6}
          placeholder={
            kind === 'duvida'
              ? 'Conte a sua dúvida do seu jeito. Se puder, diga em que tela você estava.'
              : 'Escreva do seu jeito. Se algo deu errado, conte o que você estava tentando fazer.'
          }
          className={cn(dragging && 'border-moss ring-moss/30 ring-3')}
        />

        {/* Áudio e imagens: dois botões grandes, fáceis de acertar no celular */}
        <div className='grid gap-3 sm:grid-cols-2'>
          {recorder.recording ? (
            <Button type='button' variant='destructiveOutline' size='lg' onClick={recorder.stop}>
              <SquareIcon aria-hidden='true' className='fill-current' />
              Parar gravação · {formatSeconds(recorder.seconds)}
            </Button>
          ) : (
            <Button type='button' variant='outline' size='lg' onClick={recorder.start} disabled={Boolean(audio) || sending}>
              <MicIcon aria-hidden='true' />
              {audio ? 'Áudio gravado' : 'Gravar um áudio'}
            </Button>
          )}
          <Button
            type='button'
            variant='outline'
            size='lg'
            onClick={() => fileInputRef.current?.click()}
            disabled={pictures.length >= MAX_IMAGES || sending}
          >
            <ImagePlusIcon aria-hidden='true' />
            Anexar foto ou print
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type='file'
          accept='image/*'
          multiple
          className='hidden'
          onChange={event => {
            void addImages(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />
        <p className='text-muted-foreground text-sm text-pretty'>
          {recorder.recording ? (
            `Gravando. O áudio para sozinho em ${formatSeconds(MAX_AUDIO_SECONDS)}.`
          ) : (
            <>
              Áudio de até {MAX_AUDIO_SECONDS / 60} minutos e até {MAX_IMAGES} imagens.
              <span className='max-sm:hidden'> Dá para colar um print direto na caixa de texto.</span>
            </>
          )}
        </p>
        {recorder.error && (
          <p role='alert' className='text-destructive text-sm'>
            {recorder.error}
          </p>
        )}

        {audio && (
          <div className='bg-paper flex items-center gap-3 rounded-2xl p-3'>
            <audio src={audio.url} controls className='h-10 min-w-0 flex-1' />
            <Button
              type='button'
              variant='ghost'
              size='icon-lg'
              className={alvoDeToqueClassName}
              onClick={() => setAudio(null)}
              aria-label='Apagar o áudio'
            >
              <Trash2Icon aria-hidden='true' />
            </Button>
          </div>
        )}

        {pictures.length > 0 && (
          <ul className='grid grid-cols-4 gap-3'>
            {pictures.map((picture, index) => (
              <li key={picture.id} className='relative'>
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), o next/image não otimiza */}
                <img
                  src={picture.url}
                  alt={`Imagem ${index + 1}`}
                  className='bg-paper aspect-square w-full rounded-2xl object-cover'
                />
                <button
                  type='button'
                  onClick={() => removePicture(picture.id)}
                  aria-label={`Tirar a imagem ${index + 1}`}
                  className='bg-foreground text-background absolute -top-2 -right-2 flex size-7 cursor-pointer max-md:size-9 items-center justify-center rounded-full shadow'
                >
                  <XIcon aria-hidden='true' className='size-4' />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className='flex flex-col gap-3'>
        <p className='text-sm font-medium'>
          Quem está falando?{' '}
          {kind !== 'duvida' && <span className='text-muted-foreground font-normal'>(opcional)</span>}
        </p>
        <div className='grid gap-4 sm:grid-cols-2'>
          <div className='flex flex-col gap-2'>
            <Label htmlFor='feedback-nome' className='text-muted-foreground font-normal'>
              Nome
            </Label>
            <Input ref={nameRef} id='feedback-nome' name='name' autoComplete='name' maxLength={120} />
          </div>
          <div className='flex flex-col gap-2'>
            <Label htmlFor='feedback-email' className='text-muted-foreground font-normal'>
              {kind === 'duvida' ? 'E-mail, para a resposta' : 'E-mail, se quiser resposta'}
            </Label>
            <Input
              ref={emailRef}
              id='feedback-email'
              name='email'
              type='email'
              autoComplete='email'
              maxLength={254}
              required={kind === 'duvida'}
            />
          </div>
        </div>
      </div>

      {/* Isca para robôs: fica escondida e quem preenche é descartado em silêncio */}
      <input type='text' name='site' tabIndex={-1} autoComplete='off' aria-hidden='true' className='hidden' />

      {error && (
        <p role='alert' className='text-destructive text-sm'>
          {error}
        </p>
      )}

      <Button type='submit' variant='honey' size='cta' disabled={sending} className='w-full sm:w-fit'>
        {sending ? 'Enviando…' : kind === 'duvida' ? 'Enviar dúvida' : 'Enviar para a equipe'}
      </Button>
    </form>
  )
}

export default FeedbackForm
