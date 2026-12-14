// Feedback da página /feedback: texto, imagens e um áudio. Não fica guardado no site: vai direto por e-mail
// para a equipe (FEEDBACK_EMAIL_TO), pela API do Resend. O e-mail de quem escreveu entra como Responder para
import { EMAIL_PATTERN, getDatabase } from '@/lib/server/db'
import { FEEDBACK_LIMIT, hitRateLimit, tooLargeResponse } from '@/lib/server/rate-limit'

export const dynamic = 'force-dynamic'

// A Vercel recusa corpos acima de 4,5 MB antes de chegar aqui. A página reduz as fotos e grava o áudio leve
const MAX_BODY_BYTES = 4_500_000
const MAX_FILE_BYTES = 2_500_000
const MAX_IMAGES = 4
const MAX_MESSAGE = 5000

const KIND_LABELS: Record<string, string> = {
  duvida: 'Dúvida',
  problema: 'Algo não funcionou',
  ideia: 'Ideia',
  elogio: 'Elogio',
  outro: 'Outra coisa'
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const isFile = (value: FormDataEntryValue | null): value is File => typeof value === 'object' && value !== null

const isAudio = (file: File) => file.type.startsWith('audio/') || /\/(webm|mp4|ogg)/.test(file.type)

type Attachment = { filename: string; content: string; content_type: string; content_id?: string }

const toAttachment = async (file: File, filename: string, contentId?: string): Promise<Attachment> => ({
  filename,
  content: Buffer.from(await file.arrayBuffer()).toString('base64'),
  content_type: file.type || 'application/octet-stream',
  ...(contentId && { content_id: contentId })
})

export async function POST(request: Request) {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return tooLargeResponse()

  const form = await request.formData().catch(() => null)

  if (!form) return Response.json({ error: 'Não entendemos o envio. Tente de novo.' }, { status: 400 })

  const field = (key: string, max = 300) => {
    const value = form.get(key)

    return typeof value === 'string' ? value.trim().slice(0, max) : ''
  }

  // Campo escondido que só robôs preenchem: finge que deu certo e não manda nada
  if (field('site')) return Response.json({ ok: true })

  const message = field('message', MAX_MESSAGE)
  const kind = KIND_LABELS[field('kind')] ?? ''
  const name = field('name', 120)
  const email = field('email', 254).toLowerCase()
  const images = form.getAll('images').filter(isFile).slice(0, MAX_IMAGES)
  const audioEntry = form.get('audio')
  const audio = isFile(audioEntry) && audioEntry.size > 0 ? audioEntry : null

  if (!message && !images.length && !audio) {
    return Response.json({ error: 'Escreva algo, grave um áudio ou anexe uma imagem.' }, { status: 400 })
  }

  // Dúvida precisa de resposta: sem e-mail, não há para onde responder
  if (kind === KIND_LABELS.duvida && !email) {
    return Response.json({ error: 'Deixe o seu e-mail para receber a resposta.' }, { status: 400 })
  }

  if (email && !EMAIL_PATTERN.test(email)) {
    return Response.json({ error: 'Confira o e-mail ou deixe o campo vazio.' }, { status: 400 })
  }

  if (images.some(image => !image.type.startsWith('image/') || image.size > MAX_FILE_BYTES)) {
    return Response.json({ error: 'Uma das imagens não pôde ser enviada. Tente outra.' }, { status: 400 })
  }

  if (audio && (!isAudio(audio) || audio.size > MAX_FILE_BYTES)) {
    return Response.json({ error: 'O áudio ficou grande demais. Grave um mais curto.' }, { status: 400 })
  }

  // Limite de envios por IP, com os mesmos contadores do formulário de dúvidas. Sem banco (no computador) ou com o
  // banco fora do ar, o feedback segue: perder a mensagem de um testador é pior que deixar passar um envio a mais
  const connection = getDatabase()

  if (connection) {
    try {
      const { rateLimits } = await connection
      const limited = await hitRateLimit(rateLimits, request, FEEDBACK_LIMIT)

      if (limited) return limited
    } catch (error) {
      console.error('[feedback] limite de envios', error)
    }
  }

  const apiKey = process.env.RESEND_API_KEY
  const to = (process.env.FEEDBACK_EMAIL_TO ?? '')
    .split(',')
    .map(address => address.trim())
    .filter(Boolean)

  const page = field('page', 200)
  const origin = field('origin', 80)
  const audioSeconds = Number(field('audioSeconds', 6)) || 0
  const userAgent = request.headers.get('user-agent')?.slice(0, 300) ?? ''
  const sentAt = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const who = name || email || 'Alguém sem nome'
  const preview = message.replace(/\s+/g, ' ').slice(0, 60)
  const label = kind === KIND_LABELS.duvida ? 'Dúvida' : `Feedback${kind ? ` (${kind.toLowerCase()})` : ''}`
  const subject = `${label} de ${who}${preview ? `: ${preview}${message.length > 60 ? '…' : ''}` : ''}`

  // No computador, sem a chave do Resend, o envio funciona de mentira e aparece no terminal
  if (!apiKey || !to.length) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[feedback] RESEND_API_KEY ou FEEDBACK_EMAIL_TO faltando')

      return Response.json({ error: 'O envio ainda não está ligado. Tente de novo mais tarde.' }, { status: 503 })
    }

    console.info('[feedback] (sem Resend, nada foi enviado)', {
      subject,
      images: images.map(image => `${image.type} ${image.size} B`),
      audio: audio && `${audio.type} ${audio.size} B ${audioSeconds}s`
    })

    return Response.json({ ok: true })
  }

  const imageAttachments = await Promise.all(
    images.map((image, index) => toAttachment(image, `imagem-${index + 1}.jpg`, `imagem-${index + 1}`))
  )
  const audioName = audio ? `audio.${audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'}` : ''
  const attachments = [...imageAttachments, ...(audio ? [await toAttachment(audio, audioName)] : [])]

  const details = [
    ['Nome', name],
    ['E-mail', email],
    ['Assunto', kind],
    ['Página', page],
    ['Origem', origin],
    ['Tela', field('screen', 20)],
    ['Navegador', userAgent],
    ['Enviado em', sentAt]
  ].filter(([, value]) => value)

  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#2b2620;max-width:640px">
  ${kind ? `<p style="margin:0 0 12px"><strong>${escapeHtml(kind)}</strong></p>` : ''}
  ${message ? `<div style="white-space:pre-wrap;background:#f5efe4;border-radius:12px;padding:16px;margin:0 0 16px">${escapeHtml(message)}</div>` : '<p style="color:#7a7066">(sem texto)</p>'}
  ${audio ? `<p style="margin:0 0 16px">🎙️ Áudio de ${audioSeconds} s em anexo (${audioName}).</p>` : ''}
  ${imageAttachments.map(image => `<p style="margin:0 0 12px"><img src="cid:${image.content_id}" alt="${image.filename}" style="max-width:100%;border-radius:12px"></p>`).join('')}
  <table style="font-size:13px;color:#5e554b;border-collapse:collapse;margin-top:16px">
    ${details.map(([label, value]) => `<tr><td style="padding:2px 12px 2px 0;vertical-align:top"><strong>${label}</strong></td><td style="padding:2px 0">${escapeHtml(value)}</td></tr>`).join('')}
  </table>
</div>`

  const text = [
    kind ? `Assunto: ${kind}` : null,
    message || '(sem texto)',
    audio ? `Áudio de ${audioSeconds} s em anexo.` : null,
    images.length ? `${images.length} imagem(ns) em anexo.` : null,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`)
  ]
    .filter(line => line !== null)
    .join('\n')

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.FEEDBACK_EMAIL_FROM || 'Feedback Lá Vem História <feedback@lavemhistoria.com.br>',
        to,
        ...(email && { reply_to: email }),
        subject,
        html,
        text,
        attachments
      })
    })

    if (!response.ok) {
      console.error('[feedback] Resend', response.status, await response.text().catch(() => ''))

      return Response.json({ error: 'Não conseguimos enviar agora. Tente de novo em instantes.' }, { status: 502 })
    }

    return Response.json({ ok: true })
  } catch (error) {
    console.error('[feedback] Resend', error)

    return Response.json({ error: 'Não conseguimos enviar agora. Tente de novo em instantes.' }, { status: 502 })
  }
}
