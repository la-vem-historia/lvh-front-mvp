// Eventos do Google Analytics (GA4). O plano de medição explica por que cada um existe.
//
// Um evento só sai se a pessoa aceitou os cookies e o site está no domínio de produção: fora disso o GA4 nem
// carrega (components/analytics/google-analytics.tsx) e medir() não faz nada. Em localhost e nos previews da
// Vercel, nada é enviado.
//
// Nada que identifique a pessoa entra aqui: nem e-mail, nome, CPF, telefone, texto ou áudio de resposta, nome de
// quem o livro homenageia, token de link ou código de presente. Os parâmetros são só categorias, contagens e valores
// em R$, e os tipos abaixo existem para isso continuar assim.

import type { Role } from '@/lib/lvh/types'

type TipoResposta = 'texto' | 'audio' | 'foto'
type Item = 'assinatura_mensal' | 'assinatura_anual' | 'presente_1m' | 'presente_3m' | 'presente_6m' | 'presente_12m'
type Compra = { item_id: Item; value: number; currency: 'BRL' }
type Nenhum = Record<string, never>

type Eventos = {
  // Site
  cta_click: { local: string; destino: 'criar_conta' | 'presente' | 'resgatar' | 'app' }
  abrir_duvida: { duvida: string }
  generate_lead: { origem: 'duvidas' }
  select_item: Compra
  // Cadastro e ativação
  sign_up: { method: 'email' | 'google' }
  login: { method: 'email' | 'google' }
  onboarding_concluido: { papel: Role }
  criar_livro: { papel: Role; numero_livro: number; aproveitou_respostas: 'sim' | 'nao' }
  primeira_resposta: { tipo: TipoResposta }
  salvar_resposta: { tipo: TipoResposta; numero_resposta: number }
  // O link do e-mail semanal, que sorteia uma pergunta ainda sem resposta
  abrir_pergunta_aleatoria: Nenhum
  erro_microfone: { recurso: 'gravacao' | 'ditado'; motivo: 'sem_permissao' | 'outro' }
  // Convite e compartilhamento
  convidar_colaborador: { canal: 'email' }
  contribuicao_enviada: Nenhum
  aprovar_contribuicao: { aprovada: 'sim' | 'nao' }
  share: { method: 'email'; content_type: 'livro' }
  ouvir_audio: Nenhum
  // Livro
  concluir_livro: { total_respostas: number }
  baixar_livro: { formato: 'epub' | 'zip' | 'pdf' }
  // Assinatura e presente
  ver_paywall: { motivo: string }
  begin_checkout: Compra
  resgatar_presente: { meses: number }
}

type Evento = keyof Eventos
type Parametros<E extends Evento> = Eventos[E] extends Nenhum ? [] : [Eventos[E]]

// O GA4 só monta os relatórios de compra com a lista "items"
const comItens = (parametros: Record<string, unknown>) =>
  'item_id' in parametros
    ? { ...parametros, items: [{ item_id: parametros.item_id, item_name: parametros.item_id, price: parametros.value }] }
    : parametros

// O script do GA4 carrega depois da página: um evento disparado logo na abertura espera por ele até 10 segundos.
// Fora da produção ele nunca carrega, e o evento é descartado
// A mesma chave de lib/cookies.ts. Lida aqui direto porque aquele arquivo usa hooks do React, e este também
// é importado pelo lib/lvh/api.ts, que roda em páginas do servidor
const aceitouCookies = () => {
  try {
    return window.localStorage.getItem('lvh:cookies') === 'aceito'
  } catch {
    return false
  }
}

const enviar = (evento: string, parametros: Record<string, unknown>, tentativas = 20) => {
  if (typeof window === 'undefined' || !aceitouCookies()) return
  if (window.gtag) return window.gtag('event', evento, comItens(parametros))
  if (tentativas > 0) window.setTimeout(() => enviar(evento, parametros, tentativas - 1), 500)
}

export function medir<E extends Evento>(evento: E, ...[parametros]: Parametros<E>) {
  enviar(evento, parametros ?? {})
}

// Para o que pode acontecer várias vezes, mas só conta uma vez por visita (o mesmo paywall visto em cada página)
export function medirUmaVez<E extends Evento>(chave: string, evento: E, ...parametros: Parametros<E>) {
  try {
    const key = `lvh:medido:${chave}`

    if (window.sessionStorage.getItem(key)) return
    window.sessionStorage.setItem(key, '1')
  } catch {
    // Sem sessionStorage (modo privado antigo): mede assim mesmo
  }
  medir(evento, ...parametros)
}

// O login com o Google sai do site e volta já dentro do app: a marca guarda o pedido até a volta,
// quando a sessão sabe se a conta é nova
const LOGIN_GOOGLE = 'lvh:medir-login-google'

export function marcarLoginGoogle() {
  try {
    window.sessionStorage.setItem(LOGIN_GOOGLE, '1')
  } catch {
    // Sem sessionStorage: o login com o Google fica sem medir
  }
}

// Conta nova = ainda sem livro. Quem criou a conta e saiu antes de criar o livro conta como conta nova de novo
export function conferirLoginGoogle(contaNova: boolean) {
  try {
    if (!window.sessionStorage.getItem(LOGIN_GOOGLE)) return
    window.sessionStorage.removeItem(LOGIN_GOOGLE)
  } catch {
    return
  }
  medir(contaNova ? 'sign_up' : 'login', { method: 'google' })
}
