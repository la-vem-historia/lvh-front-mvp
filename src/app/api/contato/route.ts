// Mensagens do formulário de contato (FAQ da landing e página de Ajuda). Ficam na collection contacts e
// chegam por e-mail na caixa da equipe, com o "responder" apontando para quem escreveu
import { EMAIL_PATTERN, getDatabase, missingDatabase } from '@/lib/server/db'
import type { Contact } from '@/lib/server/db'
import { contactInbox, sendEmail } from '@/lib/server/email'
import { CONTACT_LIMIT, hitRateLimit, readJson, tooLargeResponse } from '@/lib/server/rate-limit'

export const dynamic = 'force-dynamic'

const ORIGENS: Record<Contact['origem'], string> = {
  duvidas: 'Dúvidas da landing',
  ajuda: 'Página de Ajuda'
}

export async function POST(request: Request) {
  const { body, tooLarge } = await readJson(request)

  if (tooLarge) return tooLargeResponse()

  const field = (key: string) => {
    const value = body?.[key]

    return typeof value === 'string' ? value.trim() : ''
  }
  // O nome vai no assunto do e-mail: quebras de linha viram espaço
  const name = field('name').replace(/\s+/g, ' ')
  const email = field('email').toLowerCase()
  const message = field('message')
  const origem: Contact['origem'] = field('origem') === 'ajuda' ? 'ajuda' : 'duvidas'

  // Campo escondido que só robôs preenchem: finge que deu certo e não guarda nada
  if (body?.site) return Response.json({ ok: true })

  if (!name || name.length > 120 || !EMAIL_PATTERN.test(email) || email.length > 254) {
    return Response.json({ error: 'Confira o nome e o e-mail.' }, { status: 400 })
  }

  if (message.length < 5 || message.length > 4000) {
    return Response.json({ error: 'Escreva a sua mensagem em até 4.000 caracteres.' }, { status: 400 })
  }

  const connection = getDatabase()

  if (!connection && !process.env.RESEND_API_KEY) return missingDatabase() ?? Response.json({ ok: true })

  // Primeiro guarda no banco, com o limite de envios por IP. Se o banco falhar, o e-mail ainda leva a mensagem
  let saved = false

  if (connection) {
    try {
      const { contacts, rateLimits } = await connection

      const limited = await hitRateLimit(rateLimits, request, CONTACT_LIMIT)

      if (limited) return limited

      await contacts.insertOne({ name, email, message, origem, createdAt: new Date() })
      saved = true
    } catch (error) {
      console.error('[mongo]', error)
    }
  }

  let sent = false

  try {
    sent = await sendEmail({
      to: contactInbox(),
      replyTo: email,
      subject: `${ORIGENS[origem]}: mensagem de ${name}`,
      text: `${message}\n\n—\nNome: ${name}\nE-mail: ${email}\nEnviada pela ${ORIGENS[origem].toLowerCase()}`
    })
  } catch (error) {
    console.error('[resend]', error)
  }

  if (saved || sent) return Response.json({ ok: true })

  return Response.json({ error: 'Não conseguimos enviar agora. Tente de novo em instantes.' }, { status: 503 })
}
