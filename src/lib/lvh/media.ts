// Utilitários de mídia no navegador.
//
// Toda foto é redesenhada num canvas e salva de novo como JPEG antes de sair do aparelho. Isso:
// - reduz o tamanho (lado maior de 1600 px para as respostas): sobe rápido e cabe no limite da API
// - tira os metadados do arquivo original (EXIF), inclusive a localização de onde a foto foi tirada
// - garante que o que sobe é uma imagem de verdade, num formato que todo navegador abre
import { MEDIA_LIMITS, blobToDataUrl } from './midia'

export { blobToDataUrl }

// Arquivo de entrada: acima disso nem tentamos abrir (celulares atuais fazem fotos de 3 a 15 MB)
const MAX_INPUT_BYTES = 40 * 1024 * 1024
// Imagem gigante em pixels (ex.: um PNG pequeno de 30000 × 30000) trava a aba ao desenhar
const MAX_INPUT_PIXELS = 80_000_000

export class PhotoError extends Error {}

async function openImage(file: File) {
  if (!file.type.startsWith('image/') && file.type !== '') {
    throw new PhotoError('Escolha um arquivo de foto (JPG, PNG, WebP ou HEIC).')
  }
  if (file.size > MAX_INPUT_BYTES) throw new PhotoError('Esta foto é grande demais. Escolha uma de até 40 MB.')

  let bitmap: ImageBitmap

  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // Formato que o navegador não abre (HEIC no computador, arquivo corrompido)
    throw new PhotoError('Não foi possível abrir esta foto. Tente uma em JPG ou PNG.')
  }

  if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > MAX_INPUT_PIXELS) {
    bitmap.close()
    throw new PhotoError('Esta foto tem resolução grande demais. Tente outra.')
  }

  return bitmap
}

const draw = (bitmap: ImageBitmap, maxSize: number) => {
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')

  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))

  const context = canvas.getContext('2d')

  if (!context) throw new PhotoError('Não foi possível preparar a foto neste navegador.')

  // Fundo branco: PNG com transparência ficaria preto no JPEG
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  return canvas
}

const dataUrlBytes = (dataUrl: string) => Math.floor(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4)

// Foto de resposta: JPEG de até 1600 px e até 2 MB, pronta para subir
export async function preparePhoto(file: File): Promise<{ dataUrl: string; width: number; height: number }> {
  const bitmap = await openImage(file)

  try {
    const canvas = draw(bitmap, 1600)

    // Foto com muito detalhe pode passar do limite: tenta com menos qualidade antes de desistir
    for (const quality of [0.82, 0.7, 0.55]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)

      if (dataUrlBytes(dataUrl) <= MEDIA_LIMITS.photo.maxBytes) {
        return { dataUrl, width: canvas.width, height: canvas.height }
      }
    }

    throw new PhotoError('Não foi possível reduzir esta foto. Tente outra.')
  } finally {
    bitmap.close()
  }
}

// Foto da conta e da capa (ainda só no aparelho)
export async function resizeImage(file: File, maxSize = 1280, quality = 0.8): Promise<string> {
  const bitmap = await openImage(file)

  try {
    return draw(bitmap, maxSize).toDataURL('image/jpeg', quality)
  } finally {
    bitmap.close()
  }
}

export const formatSeconds = (total: number) =>
  `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
