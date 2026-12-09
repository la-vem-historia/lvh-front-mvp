'use client'

import { Toast } from '@base-ui/react/toast'
import { CircleCheckIcon, XIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

// Um gerenciador só para o app: qualquer componente chama toast() sem precisar de hook nem contexto
const toastManager = Toast.createToastManager()

export const toast = (options: { title: string; description?: string }) => toastManager.add(options)

const ToastList = () => {
  const { toasts } = Toast.useToastManager()

  return toasts.map(item => (
    <Toast.Root
      key={item.id}
      toast={item}
      data-slot='toast'
      className={cn(
        'bg-moss text-cream pointer-events-auto flex w-full items-start gap-3 rounded-2xl px-5 py-4 text-sm shadow-lg',
        'transition-[opacity,translate] duration-200 ease-out',
        'data-[starting-style]:translate-y-3 data-[starting-style]:opacity-0',
        'data-[ending-style]:translate-y-3 data-[ending-style]:opacity-0'
      )}
    >
      <CircleCheckIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0' strokeWidth={1.75} />
      <div className='flex flex-1 flex-col gap-1'>
        <Toast.Title className='font-medium' />
        <Toast.Description className='text-cream/80 text-pretty' />
      </div>
      <Toast.Close
        aria-label='Fechar aviso'
        className='text-cream/70 hover:text-cream -mt-0.5 -mr-1 cursor-pointer rounded-full p-1'
      >
        <XIcon className='size-4' />
      </Toast.Close>
    </Toast.Root>
  ))
}

// Fica no layout do app. Acima do modal (z-50), para o aviso aparecer também com ele aberto
export const Toaster = () => (
  <Toast.Provider toastManager={toastManager}>
    <Toast.Portal>
      <Toast.Viewport className='pointer-events-none fixed inset-x-4 bottom-4 z-[60] mx-auto flex max-w-md flex-col gap-2 sm:bottom-6'>
        <ToastList />
      </Toast.Viewport>
    </Toast.Portal>
  </Toast.Provider>
)
