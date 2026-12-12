// Envio de fotos e áudio para o storage (Cloudflare R2), pela API (lvh-services).
//
// O arquivo nunca passa pela API: ela devolve uma URL assinada e o navegador sobe direto no R2.
// 1. POST /books/:bookId/answers/:questionId/media → URL de PUT com tipo e tamanho travados
// 2. PUT do arquivo no R2 (sem cookie, sem Referer)
// 3. POST .../media/:uploadId/complete → a API confere o arquivo e liga à resposta
//
// Cuidados de segurança deste lado:
// - Só sobe o que o app gerou: foto reprocessada aqui (JPEG, sem EXIF nem localização) e áudio
//   gravado aqui, nos tipos e tamanhos que a API aceita. A API confere tudo de novo
// - O arquivo só vai para o storage (https em *.r2.cloudflarestorage.com), nunca para outro endereço
// - Endereço de mídia que vem de fora (API, localStorage) só é usado se for do storage ou uma data URL
//   de imagem/áudio. Nada de javascript:, http: ou outro domínio em <img>, <audio> ou fetch
// - Ids viram parte da URL da API: só passam se forem ObjectId (24 caracteres hex)

import { ApiError, apiFetch, type ApiAnswer } from './backend'

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const AUDIO_TYPES = ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg'] as const

// Os mesmos limites da API (lvh-services/src/models/media.model.ts)
export const MEDIA_LIMITS = {
  photo: { maxBytes: 2 * 1024 * 1024 },
  audio: { maxBytes: 512 * 1024, maxSeconds: 10 }
} as const

export type MediaKind = 'photo' | 'audio'

// Tipo sem parâmetros: "audio/webm;codecs=opus" → "audio/webm"
export const baseType = (mime: string) => mime.split(';')[0].trim().toLowerCase()

const OBJECT_ID = /^[a-f0-9]{24}$/

export const isMediaId = (value: unknown): value is string => typeof value === 'string' && OBJECT_ID.test(value)

// O storage: só https e só o R2. Um endereço que não for este não recebe arquivo nem vira <img>
const STORAGE_HOST = /^[a-z0-9-]+\.r2\.cloudflarestorage\.com$/

export const isStorageUrl = (value: unknown): value is string => {
  if (typeof value !== 'string') return false

  try {
    const url = new URL(value)

    return url.protocol === 'https:' && STORAGE_HOST.test(url.hostname) && !url.username && !url.password
  } catch {
    return false
  }
}

const DATA_URL = /^data:([a-z]+\/[a-z0-9.+-]+)((?:;[a-z0-9-]+=[a-z0-9.+-]+)*);base64,([a-z0-9+/]+={0,2})$/i

// Data URL de foto ou áudio gerada pelo app (ainda não subiu). Qualquer outra coisa é recusada
export const isLocalMedia = (value: unknown, kind?: MediaKind): value is string => {
  if (typeof value !== 'string' || !value.startsWith('data:')) return false

  const match = DATA_URL.exec(value)

  if (!match) return false

  const type = baseType(match[1])
  const photo = (PHOTO_TYPES as readonly string[]).includes(type)
  const audio = (AUDIO_TYPES as readonly string[]).includes(type)

  return kind === 'photo' ? photo : kind === 'audio' ? audio : photo || audio
}

export const isSafeMediaUrl = (value: unknown, kind?: MediaKind): value is string =>
  isStorageUrl(value) || isLocalMedia(value, kind)

export function dataUrlToBlob(dataUrl: string): Blob {
  const match = DATA_URL.exec(dataUrl)

  if (!match) throw new Error('Arquivo inválido.')

  const binary = atob(match[3])
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)

  return new Blob([bytes], { type: baseType(match[1]) })
}

export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })

// Baixa uma mídia (do storage ou data URL) como data URL: para copiar respostas entre livros e para a
// cópia de segurança. Sem cookie e sem cache (a URL assinada muda de dono e de validade)
export async function mediaToDataUrl(url: string, kind: MediaKind): Promise<string> {
  if (isLocalMedia(url, kind)) return url
  if (!isStorageUrl(url)) throw new Error('Endereço de mídia inválido.')

  const response = await fetch(url, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' })

  if (!response.ok) throw new Error('Não foi possível baixar a mídia.')

  const blob = await response.blob()
  const type = baseType(blob.type)
  const allowed: readonly string[] = kind === 'photo' ? PHOTO_TYPES : AUDIO_TYPES

  if (!allowed.includes(type)) throw new Error('Mídia em formato inesperado.')

  return blobToDataUrl(new Blob([blob], { type }))
}

type Upload = { id: string; url: string; method: string; headers: { 'Content-Type': string }; expiresAt: string }

const mediaPath = (bookId: string, questionId: number) => {
  if (!isMediaId(bookId) || !Number.isInteger(questionId) || questionId < 1) throw new Error('Pergunta inválida.')

  return `/books/${bookId}/answers/${questionId}/media`
}

export type UploadInput = { kind: MediaKind; dataUrl: string; seconds?: number; width?: number; height?: number }

// Sobe uma foto ou gravação e devolve a resposta como ficou no servidor e o id da mídia nova
export async function uploadMedia(
  bookId: string,
  questionId: number,
  { kind, dataUrl, seconds, width, height }: UploadInput
): Promise<{ answer: ApiAnswer; mediaId: string }> {
  if (!isLocalMedia(dataUrl, kind)) throw new ApiError(400, 'INVALID_MEDIA', 'Arquivo inválido.')

  const blob = dataUrlToBlob(dataUrl)

  if (blob.size > MEDIA_LIMITS[kind].maxBytes) {
    throw new ApiError(
      400,
      'INVALID_MEDIA',
      kind === 'photo' ? 'A foto passou de 2 MB.' : 'A gravação ficou grande demais. Grave de novo.'
    )
  }

  const { upload } = await apiFetch<{ upload: Upload }>(mediaPath(bookId, questionId), {
    method: 'POST',
    body: {
      kind,
      contentType: blob.type,
      size: blob.size,
      ...(kind === 'audio' && {
        seconds: Math.min(MEDIA_LIMITS.audio.maxSeconds, Math.max(1, Math.round(seconds ?? 1)))
      }),
      ...(kind === 'photo' && width && height && { width: Math.round(width), height: Math.round(height) })
    }
  })

  if (!isMediaId(upload.id) || upload.method !== 'PUT' || !isStorageUrl(upload.url)) {
    throw new ApiError(502, 'BAD_UPLOAD', 'O envio não pôde começar. Tente de novo mais tarde.')
  }

  let stored: Response

  try {
    stored = await fetch(upload.url, {
      method: 'PUT',
      // Só o tipo assinado; o tamanho o navegador põe sozinho
      headers: { 'Content-Type': blob.type },
      body: blob,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store'
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Sem conexão com o servidor. Confira a internet e tente de novo.')
  }

  if (!stored.ok) throw new ApiError(stored.status, 'UPLOAD_FAILED', 'Não foi possível enviar o arquivo. Tente de novo.')

  const { answer } = await apiFetch<{ answer: ApiAnswer | null }>(
    `${mediaPath(bookId, questionId)}/${upload.id}/complete`,
    { method: 'POST' }
  )

  if (!answer) throw new ApiError(502, 'BAD_UPLOAD', 'O envio não foi confirmado. Tente de novo.')

  return { answer, mediaId: upload.id }
}

export async function deleteMedia(bookId: string, questionId: number, mediaId: string) {
  if (!isMediaId(mediaId)) throw new Error('Mídia inválida.')

  const { answer } = await apiFetch<{ answer: ApiAnswer | null }>(`${mediaPath(bookId, questionId)}/${mediaId}`, {
    method: 'DELETE'
  })

  return answer
}

export async function setMediaCaption(bookId: string, questionId: number, mediaId: string, caption: string) {
  if (!isMediaId(mediaId)) throw new Error('Mídia inválida.')

  const { answer } = await apiFetch<{ answer: ApiAnswer | null }>(`${mediaPath(bookId, questionId)}/${mediaId}`, {
    method: 'PATCH',
    body: { caption }
  })

  return answer
}
