// E-mails que o próprio site manda, pela API do Resend (equipe lavemhistoria, domínio lavemhistoria.com.br).
// Hoje é só o aviso de mensagem nova do formulário de contato. Sem RESEND_API_KEY, nada sai e quem
// chamou segue sem o e-mail
const RESEND_URL = 'https://api.resend.com/emails'

// O mesmo remetente dos modelos do Resend
const FROM = 'Lá Vem História <nao-responda@lavemhistoria.com.br>'

// Caixa da equipe que recebe as mensagens. CONTACT_INBOX troca o endereço sem mexer no código
export const contactInbox = () => process.env.CONTACT_INBOX || 'ola@lavemhistoria.com.br'

type Email = {
  to: string
  subject: string
  text: string
  // Responder ao e-mail vai direto para quem escreveu
  replyTo?: string
}

// Devolve false quando o envio não está configurado. Erro do Resend vira exceção, para quem chamou decidir
export const sendEmail = async ({ to, subject, text, replyTo }: Email): Promise<boolean> => {
  const key = process.env.RESEND_API_KEY

  if (!key) return false

  const response = await fetch(RESEND_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, text, reply_to: replyTo }),
    signal: AbortSignal.timeout(8000)
  })

  if (!response.ok) throw new Error(`Resend ${response.status}: ${await response.text().catch(() => '')}`)

  return true
}
