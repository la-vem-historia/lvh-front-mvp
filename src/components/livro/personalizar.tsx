'use client'

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'

import { ImagePlusIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useUpdateUser, useUser } from '@/components/app/session'
import BookCover, { coverColors } from '@/components/livro/book-cover'
import { CORNER_OPTIONS, Corner } from '@/components/livro/cantoneiras'
import DedicationPreview from '@/components/livro/dedication-preview'
import { PaperPicker } from '@/components/app/papel'
import {
  eyebrowClassName,
  overlayDescriptionClassName,
  overlayTitleClassName,
  pageTitleClassName,
  textLinkClassName
} from '@/components/app/page-heading'

import { clothStyle } from '@/lib/lvh/cloth'
import { DEFAULT_COVER_TITLE } from '@/lib/lvh/livros'
import { PhotoError, resizeImage } from '@/lib/lvh/media'
import { DEFAULT_PAPER } from '@/lib/lvh/paper'
import type { Book, CoverColor, Paper, PhotoCorners } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'

const DEDICATION_EXAMPLE = 'Para os meus netos, Pedro e Luísa.'

// O que muda no livro enquanto a pessoa personaliza: a página mostra o livro com isso aplicado, ao vivo
export type BookDraft = Pick<
  Book,
  'title' | 'author' | 'dedication' | 'coverColor' | 'coverPhoto' | 'paper' | 'photoCorners'
>

// Personalizar o livro sem sair dele, na coluna da página do livro: o livro ao lado é a prévia e muda a cada
// escolha. Na ordem em que se lê: título, quem escreveu, dedicatória, o visual da capa e o papel.
// Salvar grava tudo de uma vez; cancelar descarta e o livro volta a ser o que era
const Personalizar = ({
  onClose,
  onSaved,
  onDraftChange,
  onPaperChange
}: {
  onClose: () => void
  onSaved: () => void
  onDraftChange: (draft: BookDraft) => void
  // Mexeu no papel: a página mostra uma folha saindo do livro, para ver o papel com texto
  onPaperChange?: () => void
}) => {
  const user = useUser()
  const updateUser = useUpdateUser()
  const fileInput = useRef<HTMLInputElement>(null)
  const [coverTitle, setCoverTitle] = useState(user.coverTitle ?? DEFAULT_COVER_TITLE)
  const [bookName, setBookName] = useState(user.bookName ?? user.name)
  const [dedication, setDedication] = useState(user.dedication ?? '')
  const [color, setColor] = useState<CoverColor>(user.coverColor ?? 'verde')
  const [photo, setPhoto] = useState<string | undefined>(user.coverPhoto)
  const [paper, setPaper] = useState<Paper>(user.paper ?? DEFAULT_PAPER)
  const [corners, setCorners] = useState<PhotoCorners>(user.photoCorners ?? 'couro')
  const [error, setError] = useState<string | null>(null)

  const author = bookName.trim() || user.name
  const title = coverTitle.trim() || DEFAULT_COVER_TITLE

  // Cada mudança vai para a prévia do livro ao lado
  useEffect(() => {
    onDraftChange({
      title,
      author,
      dedication: dedication.trim(),
      coverColor: color,
      coverPhoto: photo,
      paper,
      photoCorners: corners
    })
  }, [title, author, dedication, color, photo, paper, corners, onDraftChange])

  // Pergunta antes de tirar a foto da capa
  const [confirmRemove, setConfirmRemove] = useState(false)

  // Esc descarta, como fechar. Com a confirmação aberta, o Esc fecha só ela
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !confirmRemove) onClose()
    }

    window.addEventListener('keydown', handleKey)

    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose, confirmRemove])

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    event.target.value = ''
    if (!file) return

    // Arquivo que não abre ou grande demais: avisa em vez de não fazer nada
    try {
      setPhoto(await resizeImage(file, 900, 0.85))
      setError(null)
    } catch (reason) {
      setError(reason instanceof PhotoError ? reason.message : 'Não foi possível abrir esta foto. Tente uma em JPG ou PNG.')
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      await updateUser({
        coverTitle: coverTitle.trim(),
        bookName: bookName.trim(),
        dedication: dedication.trim(),
        coverColor: color,
        coverPhoto: photo,
        paper,
        photoCorners: corners
      })
      onSaved()
    } catch (reason) {
      setError((reason as Error).message)
    }
  }

  return (
    <form onSubmit={handleSubmit} className='flex flex-col'>
      <div className='flex flex-col gap-3 pb-6'>
        <p className={eyebrowClassName}>O livro</p>
        <h1 className={pageTitleClassName}>Personalizar</h1>
      </div>

      {/* No celular o livro fica embaixo, fora de vista: uma capa pequena aqui faz as vezes de prévia */}
      <div className='flex justify-center pb-6 lg:hidden'>
        <BookCover
          title={title}
          author={author}
          color={color}
          photo={photo}
          photoPlaceholder
          photoCorners={corners}
          year={new Date().getFullYear()}
          className='w-32 shadow-[0_14px_22px_-12px_rgb(50_38_24/0.55)]'
        />
      </div>

      <section className='flex flex-col gap-6 py-5'>
        <div className='flex flex-col gap-2'>
          <Label htmlFor='personalizar-titulo'>Título</Label>
          <Input
            id='personalizar-titulo'
            value={coverTitle}
            onChange={event => setCoverTitle(event.target.value)}
            placeholder={DEFAULT_COVER_TITLE}
          />
        </div>

        <div className='flex flex-col gap-2'>
          <Label htmlFor='personalizar-nome'>Escrito por</Label>
          <Input
            id='personalizar-nome'
            value={bookName}
            onChange={event => setBookName(event.target.value)}
            placeholder={user.name}
            required
          />
        </div>
      </section>

      <section className='flex flex-col gap-6 py-5'>
        <div className='flex flex-col gap-1'>
          <h3 className='text-sm font-medium'>Dedicatória</h3>
          <p className='text-muted-foreground text-sm'>
            A primeira página depois da capa. Se preferir, deixe em branco.
          </p>
        </div>
        <DedicationPreview
          dedication={dedication}
          title={title}
          author={author}
          placeholder={DEDICATION_EXAMPLE}
          paper={paper}
          className='mx-auto w-full max-w-80'
        />
        <Textarea
          value={dedication}
          onChange={event => setDedication(event.target.value)}
          aria-label='Dedicatória'
          placeholder={DEDICATION_EXAMPLE}
          rows={3}
        />
      </section>

      <section className='flex flex-col gap-6 py-5'>
        <div className='flex flex-col gap-6'>
          <div className='flex min-w-0 flex-1 flex-col gap-6'>
            <div className='flex flex-col gap-3'>
              <span className='text-sm font-medium'>Cor da capa</span>
              {/* Mesmo tamanho e jeito das pastilhas de cor do papel, já com a trama do tecido */}
              <div className='flex flex-wrap gap-5'>
                {(Object.keys(coverColors) as CoverColor[]).map(option => (
                  <button
                    key={option}
                    type='button'
                    aria-pressed={color === option}
                    onClick={() => setColor(option)}
                    className='flex cursor-pointer flex-col items-center gap-2 text-xs outline-none'
                  >
                    <span
                      className={cn(
                        'ring-offset-background size-12 rounded-full shadow-[0_3px_6px_-2px_rgb(60_45_30/0.35),inset_0_-2px_3px_rgb(0_0_0/0.15),inset_0_2px_2px_rgb(255_255_255/0.12)] ring-offset-3 transition-shadow',
                        color === option ? 'ring-foreground ring-2' : 'ring-border hover:ring-2'
                      )}
                      style={clothStyle(coverColors[option].cloth)}
                    />
                    <span className={color === option ? 'font-medium' : 'text-muted-foreground'}>
                      {coverColors[option].label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className='flex flex-col gap-3'>
              <span className='text-sm font-medium'>Foto na capa</span>
              {/* Uma opção só: sem foto, o quadrinho adiciona; com foto, mostra a foto e dá para alterar ou remover */}
              <div className='flex items-center gap-4'>
                <button
                  type='button'
                  onClick={() => fileInput.current?.click()}
                  aria-label={photo ? 'Alterar a foto da capa' : 'Adicionar uma foto na capa'}
                  className={cn(
                    'ring-offset-background flex size-16 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl ring-offset-3 transition-shadow outline-none',
                    photo
                      ? 'ring-foreground ring-2'
                      : 'border-border text-muted-foreground hover:border-foreground/40 border border-dashed'
                  )}
                >
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt='' className='size-full object-cover' />
                  ) : (
                    <ImagePlusIcon className='size-6' strokeWidth={1.5} />
                  )}
                </button>
                {photo ? (
                  <div className='flex items-center gap-4 text-sm'>
                    <button type='button' onClick={() => fileInput.current?.click()} className={textLinkClassName}>
                      Alterar
                    </button>
                    <button type='button' onClick={() => setConfirmRemove(true)} className={textLinkClassName}>
                      Remover
                    </button>
                  </div>
                ) : (
                  <button
                    type='button'
                    onClick={() => fileInput.current?.click()}
                    className='text-muted-foreground hover:text-foreground cursor-pointer text-sm'
                  >
                    Adicionar foto
                  </button>
                )}
              </div>
              <input
                ref={fileInput}
                type='file'
                accept='image/*'
                onChange={upload}
                className='hidden'
                aria-label='Escolher foto para a capa'
              />
            </div>

            {/* As cantoneiras seguram a foto da capa e todas as fotos do livro */}
            <div className='flex flex-col gap-3'>
              <span className='text-sm font-medium'>Cantoneiras das fotos</span>
              <div className='flex flex-wrap gap-5'>
                {(Object.keys(CORNER_OPTIONS) as PhotoCorners[]).map(option => (
                  <button
                    key={option}
                    type='button'
                    aria-pressed={corners === option}
                    onClick={() => setCorners(option)}
                    className='flex cursor-pointer flex-col items-center gap-2 text-xs outline-none'
                  >
                    <span
                      className={cn(
                        'ring-offset-background relative size-16 overflow-hidden rounded-xl ring-offset-3 transition-shadow',
                        corners === option ? 'ring-foreground ring-2' : 'ring-border hover:ring-2'
                      )}
                      style={clothStyle(coverColors[color].cloth)}
                    >
                      {/* De perto: a ponta de uma foto presa por uma cantoneira */}
                      <span className='bg-page-photo absolute top-3.5 left-3.5 size-16 shadow-[0_1px_2px_rgb(0_0_0/0.3)]' />
                      <Corner kind={option} size='30px' style={{ top: 10, left: 10, width: 30, height: 30 }} />
                    </span>
                    <span className={corners === option ? 'font-medium' : 'text-muted-foreground'}>
                      {CORNER_OPTIONS[option].label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className='flex flex-col gap-6 py-5'>
        <div className='flex flex-col gap-1'>
          <h3 className='text-sm font-medium'>Papel das páginas</h3>
          <p className='text-muted-foreground text-sm text-pretty'>
            O papel do livro quando ele é lido na tela. O cartão onde você escreve usa o mesmo papel, a menos que você
            escolha outro em Configurações.
          </p>
        </div>
        <PaperPicker
          value={paper}
          onChange={next => {
            setPaper(next)
            onPaperChange?.()
          }}
          colorLabel='Cor do papel das páginas'
        />
      </section>

      <div className='bg-background sticky bottom-0 flex items-center gap-4 py-6'>
        <Button type='submit' variant='honey' size='cta'>
          Salvar
        </Button>
        <button type='button' onClick={onClose} className={textLinkClassName}>
          Cancelar
        </button>
        {error && <p className='text-destructive text-sm'>{error}</p>}
      </div>

      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent
          showCloseButton={false}
          className='bg-cream flex flex-col gap-6 rounded-2xl p-6 sm:max-w-sm sm:p-8'
        >
          <div className='flex flex-col gap-2'>
            <DialogTitle className={overlayTitleClassName}>Remover a foto da capa?</DialogTitle>
            <DialogDescription className={overlayDescriptionClassName}>
              A capa fica sem foto. Dá para adicionar outra quando quiser.
            </DialogDescription>
          </div>
          <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
            <Button
              type='button'
              variant='ghost'
              size='lg'
              className='hover:bg-sand'
              onClick={() => setConfirmRemove(false)}
            >
              Cancelar
            </Button>
            <Button
              type='button'
              variant='destructive'
              size='lg'
              onClick={() => {
                setPhoto(undefined)
                setConfirmRemove(false)
              }}
            >
              Remover foto
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  )
}

export default Personalizar
