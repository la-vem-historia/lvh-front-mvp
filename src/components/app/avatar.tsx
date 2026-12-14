'use client'

import { useState } from 'react'

import type { User } from '@/lib/lvh/types'
import { cn } from '@/lib/utils'

type AvatarUser = Pick<User, 'name' | 'avatar' | 'socialAvatar'>

// Foto enviada pela pessoa; sem ela, a foto da conta Google; sem nenhuma, a inicial do nome sobre o creme
const Avatar = ({ user, className }: { user: AvatarUser; className?: string }) => {
  const src = user.avatar || user.socialAvatar
  // Foto que não carregou (link do Google vencido, sem internet): volta para a inicial
  const [failed, setFailed] = useState<string | null>(null)

  return (
    <span
      className={cn(
        'bg-sand text-foreground flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-medium',
        className
      )}
    >
      {src && failed !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=''
          // O Google recusa algumas fotos de perfil quando o pedido diz de qual site veio
          referrerPolicy='no-referrer'
          onError={() => setFailed(src)}
          className='size-full object-cover'
        />
      ) : (
        <span aria-hidden='true'>{user.name.trim().charAt(0).toUpperCase() || '?'}</span>
      )}
    </span>
  )
}

export default Avatar
