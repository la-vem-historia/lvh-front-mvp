// Camada de dados do app.
// - Conta, livros, catálogo e respostas vêm da API (lvh-services). O localStorage guarda um espelho
//   deles: o app lê daqui na hora e toda mudança passa pela API.
// - Fotos e áudio das respostas sobem para o storage (R2) pela API (ver midia.ts). Enquanto não sobem
//   (sem conexão), ficam no aparelho como data URL e sobem depois.
// - Leitores, colaboradores, links de voz, marcadores, presente, preferências da conta e a foto da
//   capa ainda moram só no navegador, até ganharem rota na API.

import {
  API_URL,
  ApiError,
  apiFetch,
  apiGetIfChanged,
  type ApiAnswer,
  type ApiAudio,
  type ApiBook,
  type ApiCatalog,
  type ApiMe,
  type ApiUser
} from './backend'
import { bookTitle, DEFAULT_COVER_TITLE } from './livros'
import { DEFAULT_PAPER } from './paper'
import {
  deleteMedia,
  isMediaId,
  isStorageUrl,
  mediaToDataUrl,
  setMediaCaption,
  uploadMedia,
  type MediaKind
} from './midia'
import { chaptersFor, setBank, type BankChapter } from './perguntas'
import { EXTRA_SLOT_PRICE, PLAN_PRICES } from './precos'
import type {
  Answer,
  AudioRecording,
  AnswerChanges,
  Billing,
  Book,
  Chapter,
  Collaborator,
  CollaboratorView,
  LoginProvider,
  Contribution,
  Question,
  QuestionContext,
  RoleRequest,
  NewBookInput,
  Role,
  Share,
  User,
  UserBook,
  UserBookChanges,
  UserChanges
} from './types'
import { USER_KEY } from '@/lib/lvh/conta-salva'
import { medir } from '@/lib/medir'

const ACCOUNTS_KEY = 'lvh:accounts'
const ANSWERS_KEY = 'lvh:answers'
// Respostas gravadas aqui que ainda não chegaram na API (sem conexão, por exemplo)
const PENDING_ANSWERS_KEY = 'lvh:answers-pending'
const CATALOG_KEY = 'lvh:catalog'
const SHARES_KEY = 'lvh:shares'
const ROLE_REQUESTS_KEY = 'lvh:role-requests'
const COLLABORATORS_KEY = 'lvh:collaborators'
const CONTRIBUTIONS_KEY = 'lvh:contributions'
const AUDIO_LINKS_KEY = 'lvh:audio-links'
const BOOKMARKS_KEY = 'lvh:bookmarks'
const BOOKS_KEY = 'lvh:books'
const PRINT_INTEREST_KEY = 'lvh:livro-impresso'
// Perguntas com legenda de foto alterada aqui que ainda não chegou na API
const MEDIA_PENDING_KEY = 'lvh:media-pending'
// Quando vence a primeira URL assinada de foto/áudio do livro: antes disso, o app busca as respostas de novo
const MEDIA_EXPIRES_KEY = 'lvh:media-expires'

// Tudo o que é de um livro (respostas, leitores, colaboradores, voz) fica numa chave com o id dele
const PER_BOOK_KEYS = [
  ANSWERS_KEY,
  PENDING_ANSWERS_KEY,
  BOOKMARKS_KEY,
  SHARES_KEY,
  COLLABORATORS_KEY,
  CONTRIBUTIONS_KEY,
  AUDIO_LINKS_KEY,
  PRINT_INTEREST_KEY,
  MEDIA_PENDING_KEY,
  MEDIA_EXPIRES_KEY
]

const read = <T>(key: string, fallback: T): T => {
  try {
    const value = window.localStorage.getItem(key)

    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

const write = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))

    return true
  } catch {
    // Sem storage ou sem espaço (fotos e áudio pesam): quem chamou decide o que fazer
    return false
  }
}

// Nome a partir do e-mail quando a pessoa entra sem ter criado conta antes
const nameFromEmail = (email: string) => {
  const first = email.split('@')[0].split(/[._-]/)[0]

  return first ? first.charAt(0).toUpperCase() + first.slice(1) : 'Você'
}

// O nome que a pessoa (ou a conta Google) informou. Vazio quando só temos o palpite tirado do e-mail
export const informedName = (user: User) => (user.name === nameFromEmail(user.email) ? '' : user.name)

// Campos que vêm do livro ativo: nunca ficam guardados no usuário
const BOOK_FIELDS = [
  'activeBook',
  'profile',
  'coverTitle',
  'bookName',
  'dedication',
  'coverColor',
  'coverPhoto',
  'paper',
  'photoCorners',
  'onboarded'
] as const

const stripBookFields = (user: User): User => {
  const raw = { ...user }

  BOOK_FIELDS.forEach(field => delete raw[field])

  return raw
}

// Contas que já entraram neste navegador, por e-mail. Sair encerra só a sessão; a conta continua
// aqui para o próximo login saber que ela existe
const saveUser = (user: User) => {
  const raw = stripBookFields(user)
  const accounts = read<Record<string, User>>(ACCOUNTS_KEY, {})

  write(ACCOUNTS_KEY, { ...accounts, [raw.email]: raw })

  return write(USER_KEY, raw)
}

const readBooks = () => read<UserBook[]>(BOOKS_KEY, [])

const rawUser = () => read<User | null>(USER_KEY, null)

// O usuário que o app enxerga: a conta mais os campos do livro aberto
const withActiveBook = (user: User): User => {
  const books = readBooks()
  const book = books.find(item => item.id === user.activeBookId) ?? books[0]

  return {
    ...user,
    activeBookId: book?.id,
    activeBook: book,
    profile: book?.role,
    coverTitle: book?.coverTitle,
    bookName: book?.bookName,
    dedication: book?.dedication,
    coverColor: book?.coverColor,
    coverPhoto: book?.coverPhoto,
    paper: book?.paper,
    photoCorners: book?.photoCorners,
    onboarded: Boolean(book)
  }
}

const activeBookId = () => {
  const user = rawUser()

  return user ? withActiveBook(user).activeBookId : undefined
}

const bookKey = (key: string, bookId = activeBookId()) => `${key}:${bookId ?? 'sem-livro'}`

const findAccount = (email: string) => {
  const current = read<User | null>(USER_KEY, null)

  return read<Record<string, User>>(ACCOUNTS_KEY, {})[email] ?? (current?.email === email ? current : undefined)
}

export type LoginResult = { user: User; isNew: boolean }

// ─── Cache local da API ──────────────────────────────────────────────────────
// O servidor é a fonte da verdade e o localStorage é um espelho dele: o app lê daqui (instantâneo,
// sem rede), toda mudança passa pela API e a resposta substitui o que estava aqui.
// GET /me, ao abrir o app, recarrega tudo de uma vez

// Livro como o app usa: null da API vira campo ausente. A foto da capa ainda é só deste navegador
// (vai para o storage de mídia junto com áudio e fotos), então vem do cache
const fromApiBook = (remote: ApiBook, local?: UserBook): UserBook => ({
  id: remote.id,
  role: remote.role,
  recipientName: remote.recipientName,
  recipientGender: remote.recipientGender,
  childOf: remote.childOf ?? undefined,
  coverTitle: remote.coverTitle ?? undefined,
  bookName: remote.bookName ?? undefined,
  dedication: remote.dedication ?? undefined,
  coverColor: remote.coverColor ?? undefined,
  coverPhoto: local?.coverPhoto,
  status: remote.status,
  concludedAt: remote.concludedAt ?? undefined,
  answeredCount: remote.answeredCount,
  createdAt: remote.createdAt
})

const cacheBooks = (remote: ApiBook[]) => {
  const local = new Map(readBooks().map(book => [book.id, book]))

  saveBooks(remote.map(book => fromApiBook(book, local.get(book.id))))
}

const cacheBook = (remote: ApiBook) => {
  const books = readBooks()
  const book = fromApiBook(remote, books.find(item => item.id === remote.id))
  const exists = books.some(item => item.id === remote.id)

  saveBooks(exists ? books.map(item => (item.id === remote.id ? book : item)) : [...books, book])

  return book
}

// Junta a conta que veio da API com o que este navegador já guarda dela (preferências locais).
// E-mail, nome, foto da conta social, livro aberto e vagas valem os do servidor
const adoptRemoteUser = (remote: ApiUser, books?: ApiBook[]): User => {
  if (books) cacheBooks(books)

  const local = findAccount(remote.email)
  const user: User = {
    ...local,
    email: remote.email,
    name: remote.name ?? local?.name ?? nameFromEmail(remote.email),
    socialAvatar: remote.avatarUrl || undefined,
    providers: remote.providers.length ? remote.providers : local?.providers,
    activeBookId: remote.activeBookId ?? undefined,
    extraSlots: Math.max(0, remote.slots.total - 1),
    createdAt: remote.createdAt,
    // Ausente: API antiga, ainda sem pagamento (mantém o que havia)
    subscription: remote.subscription !== undefined ? remote.subscription : local?.subscription,
    // Presente: vem do servidor (resgate pela API). Ausente: API antiga, mantém o que havia
    giftUntil: remote.giftUntil !== undefined ? (remote.giftUntil ?? undefined) : local?.giftUntil
  }

  saveUser(user)

  return withActiveBook(user)
}

// Conta que veio numa resposta da API (ex.: depois de cancelar a renovação): substitui a do navegador
export const applyApiUser = (remote: ApiUser): User => adoptRemoteUser(remote)

// Campos opcionais do livro: ausente/vazio no app vira null na API (volta ao padrão)
const BOOK_API_FIELDS = [
  'role',
  'recipientName',
  'recipientGender',
  'childOf',
  'coverTitle',
  'bookName',
  'dedication',
  'coverColor'
] as const
const NULLABLE_BOOK_FIELDS = new Set(['childOf', 'coverTitle', 'bookName', 'dedication', 'coverColor'])

const toApiBookChanges = (changes: UserBookChanges) =>
  Object.fromEntries(
    BOOK_API_FIELDS.filter(field => field in changes).map(field => {
      const value = changes[field]

      return [field, NULLABLE_BOOK_FIELDS.has(field) ? (value || null) : value]
    })
  )

// Sai a conta e o que é da aba (a saudação do painel), para a próxima pessoa a entrar neste navegador não ver
// nada da anterior
const forgetSession = () => {
  try {
    window.localStorage.removeItem(USER_KEY)
    Object.keys(window.sessionStorage)
      .filter(key => key.startsWith('lvh:'))
      .forEach(key => window.sessionStorage.removeItem(key))
  } catch {}
}

// Login sem senha: a pessoa só informa o e-mail e recebe um código. A resposta da API é a mesma
// exista a conta ou não (ninguém descobre quem é cliente)
export async function sendLoginCode(email: string): Promise<void> {
  await apiFetch('/auth/email/start', { method: 'POST', body: { email } })
}

export async function verifyLoginCode(email: string, code: string): Promise<LoginResult> {
  if (!/^\d{6}$/.test(code)) throw new Error('O código tem 6 números. Confira o e-mail que enviamos.')

  const { isNew } = await apiFetch<{ user: ApiUser; isNew: boolean }>('/auth/email/verify', {
    method: 'POST',
    body: { email, code }
  })
  // Sessão aberta: traz a conta, os livros e o catálogo de uma vez para o cache
  const [me] = await Promise.all([apiFetch<ApiMe>('/me'), loadCatalog()])
  const user = adoptRemoteUser(me.user, me.books)

  if (user.activeBookId) await syncAnswers(user.activeBookId)

  return { user, isNew }
}

const providerNames: Record<LoginProvider, string> = { google: 'Google', apple: 'Apple', facebook: 'Facebook' }

// Entrar com Google sai do site: a API leva ao Google e, na volta, abre a sessão no cookie e
// devolve a pessoa para returnTo. A promessa não resolve porque a página é trocada
export async function signInWithProvider(provider: LoginProvider, returnTo = '/app'): Promise<LoginResult> {
  if (provider !== 'google') {
    throw new Error(`Entrar com ${providerNames[provider]} chega em breve. Use o Google ou o código por e-mail.`)
  }

  window.location.assign(`${API_URL}/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`)

  return new Promise<LoginResult>(() => {})
}

export type { LoginProvider }

// Todas as perguntas de um papel, na ordem do livro
const questionsFor = (role: string | undefined) => chaptersFor(role).flatMap(chapter => chapter.questions)

// Respostas que saem do livro ao trocar de papel: as de perguntas do papel antigo que o papel novo não tem.
// Conta também as perguntas de dois papéis (de mãe e de avó, por exemplo), não só as de um papel só
const lostOnRoleChange = (from: string | undefined, to: string, answers: Record<number, Answer>) => {
  const kept = new Set(questionsFor(to).map(question => question.id))

  return questionsFor(from)
    .filter(question => !kept.has(question.id) && isAnswered(answers[question.id]))
    .map(question => question.id)
}

export async function countAnswersLostOnRoleChange(from: string | undefined, to: string): Promise<number> {
  return lostOnRoleChange(from, to, read<Record<number, Answer>>(bookKey(ANSWERS_KEY), {})).length
}

// Troca o papel do livro aberto. As respostas de perguntas que o papel novo não tem são apagadas
export async function changeProfile(profile: string): Promise<User> {
  const current = await getCurrentUser()

  if (!current?.activeBook) throw new Error('Sessão expirada. Entre de novo.')

  const key = bookKey(ANSWERS_KEY, current.activeBook.id)
  const answers = read<Record<number, Answer>>(key, {})
  const lost = lostOnRoleChange(current.profile, profile, answers)

  if (current.profile !== profile && lost.length) {
    write(key, Object.fromEntries(Object.entries(answers).filter(([id]) => !lost.includes(Number(id)))))
  }

  await updateBook(current.activeBook.id, { role: profile as Role })

  return (await getCurrentUser()) as User
}

export async function signOut() {
  // Antes de sair, tenta enviar o que ainda está só neste aparelho (texto, fotos, áudio), por até 5 s
  const bookId = activeBookId()

  if (bookId) await Promise.race([flushBook(bookId), new Promise(resolve => setTimeout(resolve, 5000))]).catch(() => {})

  // Encerra a sessão no servidor (o cookie para de valer); se a rede falhar, sai do mesmo jeito
  await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {})

  forgetServerCopies()
  forgetSession()
}

// Confere com o servidor se a sessão ainda vale (o cookie é HttpOnly, só a API sabe) e traz a conta
// atualizada. Sessão vencida ou encerrada em outro aparelho: devolve null e quem chamou manda
// para /entrar. Sem conexão: segue com o que o navegador já tem
export async function syncSession(): Promise<User | null> {
  try {
    const [{ user, books }] = await Promise.all([apiFetch<ApiMe>('/me'), loadCatalog()])
    const current = adoptRemoteUser(user, books)

    if (current.activeBookId) await syncAnswers(current.activeBookId)

    return current
  } catch (reason) {
    if (reason instanceof ApiError && reason.status === 401) {
      forgetServerCopies()
      forgetSession()

      return null
    }

    return getCurrentUser()
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const user = rawUser()

  return user ? withActiveBook(user) : null
}

// Campos do livro vão para o livro aberto; o resto fica na conta
export async function updateUser(changes: UserChanges): Promise<User> {
  const current = rawUser()

  if (!current) throw new Error('Sessão expirada. Entre de novo.')

  const { profile, coverTitle, bookName, dedication, coverColor, coverPhoto, paper, photoCorners, ...accountChanges } =
    changes

  // Ter livro é o que conta como onboarding feito; não é um campo da conta
  delete accountChanges.onboarded

  // O nome é da conta no servidor; o resto da conta ainda fica só no navegador
  if (typeof accountChanges.name === 'string' && accountChanges.name.trim()) {
    const { user: remote } = await apiFetch<{ user: ApiUser }>('/me', {
      method: 'PATCH',
      body: { name: accountChanges.name.trim() }
    })

    accountChanges.name = remote.name ?? accountChanges.name
  }
  const bookChanges: UserBookChanges = {
    ...('profile' in changes && { role: profile as Role }),
    ...('coverTitle' in changes && { coverTitle }),
    ...('bookName' in changes && { bookName }),
    ...('dedication' in changes && { dedication }),
    ...('coverColor' in changes && { coverColor }),
    ...('coverPhoto' in changes && { coverPhoto }),
    ...('paper' in changes && { paper }),
    ...('photoCorners' in changes && { photoCorners })
  }
  const bookId = withActiveBook(current).activeBookId

  if (Object.keys(bookChanges).length) {
    if (!bookId) throw new Error('Crie um livro antes de personalizar.')
    await updateBook(bookId, bookChanges)
  }

  const user = { ...rawUser()!, ...accountChanges }

  if (!saveUser(user)) throw new Error('Não foi possível salvar.')

  return withActiveBook(user)
}

// Livros

export async function getBooks(): Promise<UserBook[]> {
  return readBooks()
}

const saveBooks = (books: UserBook[]) => {
  if (!write(BOOKS_KEY, books)) throw new Error('Não foi possível salvar o livro.')
}

// Respostas de outro livro que valem para o livro novo: as que existem para o papel novo e
// não falam de quem recebe o livro
const copyableAnswers = (fromId: string, role: Role) => {
  const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, fromId), {})

  return questionsFor(role)
    .filter(question => !question.aboutRecipient && isAnswered(answers[question.id]))
    .map(question => answers[question.id])
}

export async function countCopyableAnswers(fromId: string, role: Role): Promise<number> {
  return copyableAnswers(fromId, role).length
}

// Cria o livro, abre ele e, se pedido, copia as respostas de outro livro (com fotos e voz)
export async function createBook({ copyFrom, ...input }: NewBookInput): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  // O servidor confere a vaga (de forma atômica) e já deixa o livro novo aberto
  const created = await apiFetch<{ book: ApiBook; user: ApiUser }>('/books', {
    method: 'POST',
    body: {
      role: input.role,
      recipientName: input.recipientName,
      recipientGender: input.recipientGender,
      ...(input.childOf && { childOf: input.childOf })
    }
  })
  const book = cacheBook(created.book)

  // A cópia das respostas é feita no aparelho: fotos e voz do outro livro são baixadas e sobem de novo
  // como mídia do livro novo (o arquivo de um livro nunca é compartilhado com outro)
  if (copyFrom) {
    const now = new Date().toISOString()

    await syncAnswers(copyFrom).catch(() => {})

    const portable = await Promise.all(copyableAnswers(copyFrom, book.role).map(toPortableAnswer))
    const copied = Object.fromEntries(portable.map(answer => [answer.questionId, { ...answer, updatedAt: now }]))

    if (!write(bookKey(ANSWERS_KEY, book.id), copied)) {
      await apiFetch(`/books/${book.id}`, { method: 'DELETE' }).catch(() => {})
      saveBooks(readBooks().filter(item => item.id !== book.id))
      throw new Error('Não deu para copiar as respostas: o espaço do navegador acabou.')
    }

    // As copiadas sobem para a API aos poucos, sem segurar a tela
    writePending(book.id, Object.keys(copied).map(Number))
    void flushBook(book.id).catch(() => {})
  }

  return adoptRemoteUser(created.user)
}

export async function updateBook(id: string, changes: UserBookChanges): Promise<UserBook> {
  const apiChanges = toApiBookChanges(changes)
  let book = readBooks().find(item => item.id === id)

  if (!book) throw new Error('Livro não encontrado.')

  // Só manda o que mudou e o que a API guarda; concluir e reabrir têm rotas próprias
  if (Object.keys(apiChanges).length) {
    const { book: remote } = await apiFetch<{ book: ApiBook }>(`/books/${id}`, { method: 'PATCH', body: apiChanges })

    book = cacheBook(remote)
  }

  // A foto da capa ainda fica só no aparelho
  if ('coverPhoto' in changes) {
    book = { ...book, coverPhoto: changes.coverPhoto }
    saveBooks(readBooks().map(item => (item.id === id ? book! : item)))
  }

  return book
}

export async function setActiveBook(id: string): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const { user: remote } = await apiFetch<{ user: ApiUser }>('/me', { method: 'PATCH', body: { activeBookId: id } })
  const next = adoptRemoteUser(remote)

  await syncAnswers(id).catch(() => {})

  return next
}

// Exclusão definitiva do livro: respostas, leitores, colaboradores e voz somem junto
export async function deleteBook(id: string): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const { user: remote } = await apiFetch<{ user: ApiUser }>(`/books/${id}`, { method: 'DELETE' })

  saveBooks(readBooks().filter(book => book.id !== id))
  PER_BOOK_KEYS.forEach(key => {
    try {
      window.localStorage.removeItem(bookKey(key, id))
    } catch {}
  })

  return adoptRemoteUser(remote)
}

// Quantas perguntas cada livro já tem respondidas, para a lista de livros. A API conta (só o livro
// aberto tem as respostas no aparelho); no livro aberto, o aparelho pode estar mais à frente
// (resposta pendente, sem conexão)
export async function countAnsweredByBook(): Promise<Record<string, number>> {
  const openId = activeBookId()

  return Object.fromEntries(
    readBooks().map(book => {
      if (book.id !== openId) return [book.id, book.answeredCount ?? 0]

      const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, book.id), {})
      const local = questionsFor(book.role).filter(question => isAnswered(answers[question.id])).length

      return [book.id, Math.max(local, book.answeredCount ?? 0)]
    })
  )
}

// Um plano só, com tudo: a assinatura dá uma vaga de livro em andamento; cada vaga a mais custa o valor de extra.
// No anual, sai R$ 24,90 por mês, pagos de uma vez
export const subscription = { base: PLAN_PRICES.mensal, extra: EXTRA_SLOT_PRICE }

const isInProgress = (book: UserBook) => book.status !== 'concluido'

const slotInfo = () => {
  const extraSlots = rawUser()?.extraSlots ?? 0

  return { slots: 1 + extraSlots, extraSlots, inProgress: readBooks().filter(isInProgress).length }
}

export async function hasFreeSlot(): Promise<boolean> {
  const { slots, inProgress } = slotInfo()

  return inProgress < slots
}

export async function getBilling(): Promise<Billing> {
  const { slots, extraSlots, inProgress } = slotInfo()
  const { base, extra } = subscription

  const giftUntil = rawUser()?.giftUntil

  return {
    giftUntil: giftUntil && new Date(giftUntil) > new Date() ? giftUntil : undefined,
    base,
    extraSlots,
    extraPrice: extra,
    total: Math.round((base + extraSlots * extra) * 100) / 100,
    slots,
    inProgress
  }
}

// Vaga extra é paga: só o pagamento muda isso (a API recusa vindo do app)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function setExtraSlots(_extraSlots: number): Promise<User> {
  throw new Error('Vagas extras chegam junto com o pagamento. Por enquanto, conclua um livro para liberar a vaga.')
}

// Concluir: o livro fica pronto, continua online para quem lê e libera a vaga
export async function concludeBook(id: string): Promise<UserBook> {
  const { book, user } = await apiFetch<{ book: ApiBook; user: ApiUser }>(`/books/${id}/conclude`, { method: 'POST' })

  adoptRemoteUser(user)

  return cacheBook(book)
}

// Reabrir para mudar algo: volta a ocupar uma vaga
export async function reopenBook(id: string): Promise<UserBook> {
  const { book, user } = await apiFetch<{ book: ApiBook; user: ApiUser }>(`/books/${id}/reopen`, { method: 'POST' })

  adoptRemoteUser(user)

  return cacheBook(book)
}

export async function getChapters(user: User): Promise<Chapter[]> {
  return chaptersFor(user.profile, user.activeBook ?? {})
}

export async function getQuestionContext(user: User, questionId: number): Promise<QuestionContext | null> {
  const chapters = await getChapters(user)
  const questions = chapters.flatMap(chapter => chapter.questions)
  const index = questions.findIndex(question => question.id === questionId)

  if (index === -1) return null

  const chapterIndex = chapters.findIndex(chapter => chapter.questions.some(question => question.id === questionId))
  const chapter = chapters[chapterIndex]
  const next = questions[index + 1]

  return {
    question: questions[index],
    chapter,
    chapterIndex,
    position: chapter.questions.findIndex(question => question.id === questionId),
    previous: questions[index - 1],
    next,
    nextChapter: next && !chapter.questions.includes(next) ? chapters[chapterIndex + 1] : undefined
  }
}

// A pergunta da semana: a primeira ainda sem resposta, na ordem do livro
export async function getNextQuestion(user: User): Promise<Question | undefined> {
  const [chapters, answers] = await Promise.all([getChapters(user), getAnswers()])

  return chapters.flatMap(chapter => chapter.questions).find(question => !isAnswered(answers[question.id]))
}

// Para quem prefere fugir da ordem: qualquer pergunta ainda sem resposta
export async function getRandomQuestion(user: User): Promise<Question | undefined> {
  const [chapters, answers] = await Promise.all([getChapters(user), getAnswers()])
  const open = chapters.flatMap(chapter => chapter.questions).filter(question => !isAnswered(answers[question.id]))

  return open[Math.floor(Math.random() * open.length)]
}

export const isAnswered = (answer?: Answer) =>
  Boolean(answer && (answer.text.trim() || answer.photos.length || answer.audio))

export async function getAnswers(): Promise<Record<number, Answer>> {
  await ensureFreshMedia(activeBookId())

  return read<Record<number, Answer>>(bookKey(ANSWERS_KEY), {})
}

export async function getAnswer(questionId: number): Promise<Answer | undefined> {
  return (await getAnswers())[questionId]
}

export async function saveAnswer(questionId: number, changes: AnswerChanges): Promise<Answer> {
  const bookId = activeBookId()
  const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, bookId), {})
  const current = answers[questionId] ?? { questionId, text: '', photos: [], updatedAt: '' }
  const answer: Answer = { ...current, ...changes, updatedAt: new Date().toISOString() }

  // Primeiro neste aparelho (a tela não espera a rede), depois na API
  if (!write(bookKey(ANSWERS_KEY, bookId), { ...answers, [questionId]: answer })) {
    throw new Error('Não foi possível salvar. O espaço do navegador pode ter acabado.')
  }

  // Pergunta respondida agora: conta uma vez, quando a resposta deixa de estar vazia (o texto salva a cada pausa)
  if (!isAnswered(current) && isAnswered(answer)) void measureNewAnswer(changes)

  if (bookId) {
    writePending(bookId, [questionId])
    await pushAnswer(bookId, questionId)

    // A conexão está de pé: aproveita para enviar o que tinha ficado pendente, sem segurar a tela
    if (readPending(bookId).size) void flushPendingAnswers(bookId)
  }

  return answer
}

// O que fez a pergunta contar como respondida, e quantas a conta já tem somando todos os livros
const measureNewAnswer = async (changes: AnswerChanges) => {
  const tipo = changes.audio ? 'audio' : changes.photos?.length ? 'foto' : 'texto'
  const total = Object.values(await countAnsweredByBook()).reduce((sum, count) => sum + count, 0)

  if (total === 1) medir('primeira_resposta', { tipo })
  medir('salvar_resposta', { tipo, numero_resposta: total })
}

// ─── Respostas na API ────────────────────────────────────────────────────────
// A resposta é gravada no aparelho na hora e enviada logo em seguida. O que não chega (sem
// conexão) fica marcado como pendente e sobe na próxima gravação ou ao abrir o app. Cada pergunta
// tem uma fila própria: uma gravação antiga nunca chega à API depois de uma mais nova, e cada envio
// manda o estado mais recente do aparelho, não o do momento em que foi pedido

const readPending = (bookId: string) => new Set(read<number[]>(bookKey(PENDING_ANSWERS_KEY, bookId), []))

const writePending = (bookId: string, add: number[] = [], remove: number[] = []) => {
  const pending = readPending(bookId)

  add.forEach(id => pending.add(id))
  remove.forEach(id => pending.delete(id))
  write(bookKey(PENDING_ANSWERS_KEY, bookId), [...pending])
}

const answerQueues = new Map<string, Promise<void>>()

const pushAnswer = (bookId: string, questionId: number) => {
  const key = `${bookId}:${questionId}`

  const run = (answerQueues.get(key) ?? Promise.resolve())
    .catch(() => {})
    .then(async () => {
      const answer = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, bookId), {})[questionId]

      try {
        await apiFetch(`/books/${bookId}/answers/${questionId}`, {
          method: 'PUT',
          body: {
            text: answer?.text ?? '',
            hasMedia: Boolean(answer && (answer.photos.length || answer.audio))
          }
        })
        writePending(bookId, [], [questionId])
      } catch (reason) {
        // Recusada pela API (pergunta que saiu do livro, texto grande demais): não adianta reenviar
        if (reason instanceof ApiError && reason.status >= 400 && reason.status < 500 && ![401, 409, 429].includes(reason.status)) {
          writePending(bookId, [], [questionId])
        }

        if (reason instanceof ApiError && reason.status === 0) {
          throw new Error('Salvo neste aparelho. Enviamos assim que a conexão voltar.')
        }

        throw reason
      }
    })

  answerQueues.set(key, run)
  void run.finally(() => {
    if (answerQueues.get(key) === run) answerQueues.delete(key)
  }).catch(() => {})

  return run
}

// Reenvia o que ficou pendente. Para no primeiro erro de conexão (o resto fica para depois)
async function flushPendingAnswers(bookId: string) {
  for (const questionId of readPending(bookId)) {
    try {
      await pushAnswer(bookId, questionId)
    } catch (reason) {
      if (!(reason instanceof ApiError) || reason.status === 0 || reason.status === 429) return
    }
  }
}

// Traz as respostas do livro da API para o aparelho. O texto com alteração pendente aqui não é
// sobrescrito; fotos e áudio vêm do servidor, mais o que ainda está só no aparelho (sobe em seguida)
async function syncAnswers(bookId: string) {
  const { answers: remote } = await apiFetch<{ answers: ApiAnswer[]; answeredCount: number }>(
    `/books/${bookId}/answers`
  )
  const local = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, bookId), {})
  const pending = readPending(bookId)
  const captionsPending = readCaptionsPending(bookId)
  const merged: Record<number, Answer> = {}
  const remoteIds = new Set(remote.map(answer => answer.questionId))

  remote.forEach(answer => {
    const mine = local[answer.questionId]

    merged[answer.questionId] = {
      questionId: answer.questionId,
      text: pending.has(answer.questionId) && mine ? mine.text : answer.text,
      ...mergeMedia(mine, answer, captionsPending.has(answer.questionId)),
      updatedAt: pending.has(answer.questionId) && mine ? mine.updatedAt : answer.updatedAt
    }
  })

  // Só neste aparelho: a mídia que já tinha subido e o servidor não tem mais sai daqui
  Object.values(local)
    .filter(answer => !remoteIds.has(answer.questionId))
    .forEach(answer => {
      merged[answer.questionId] = { ...answer, ...unsentMediaOf(answer) }
    })

  // Respondidas aqui que a API não conhece (gravadas sem conexão ou antes do backend): sobem agora
  const unsent = Object.values(merged)
    .filter(answer => isAnswered(answer) && !remoteIds.has(answer.questionId))
    .map(answer => answer.questionId)

  write(bookKey(ANSWERS_KEY, bookId), merged)
  noteMediaExpiry(bookId, remote)
  if (unsent.length) writePending(bookId, unsent)

  await flushPendingAnswers(bookId)

  // Fotos e áudio que ainda não subiram (sem conexão, ou de antes do storage): sobem em segundo plano
  void flushMedia(bookId).catch(() => {})
}

// ─── Fotos e áudio ───────────────────────────────────────────────────────────
// Adicionar funciona sem conexão: a mídia fica no aparelho (data URL, sem id) e sobe assim que der.
// Remover uma mídia que já subiu precisa da API (o arquivo sai do storage na hora). Cada pergunta
// tem uma fila: envios e legendas da mesma resposta nunca se cruzam

const SAVED_HERE = 'Salvo neste aparelho. Enviamos assim que a conexão voltar.'

const readAnswersOf = (bookId: string) => read<Record<number, Answer>>(bookKey(ANSWERS_KEY, bookId), {})

const writeAnswerOf = (bookId: string, answer: Answer) => {
  if (!write(bookKey(ANSWERS_KEY, bookId), { ...readAnswersOf(bookId), [answer.questionId]: answer })) {
    throw new Error('Não foi possível salvar. O espaço do navegador pode ter acabado.')
  }

  return answer
}

const readCaptionsPending = (bookId: string) => new Set(read<number[]>(bookKey(MEDIA_PENDING_KEY, bookId), []))

const writeCaptionsPending = (bookId: string, questionId: number, pending: boolean) => {
  const set = readCaptionsPending(bookId)

  if (pending) set.add(questionId)
  else set.delete(questionId)
  write(bookKey(MEDIA_PENDING_KEY, bookId), [...set])
}

type PhotoItem = { src: string; caption: string; id: string | null }

const photoItems = (answer?: Answer): PhotoItem[] =>
  (answer?.photos ?? []).map((src, index) => ({
    src,
    caption: answer?.photoCaptions?.[index] ?? '',
    id: answer?.photoIds?.[index] ?? null
  }))

const photoFields = (items: PhotoItem[]) => ({
  photos: items.map(item => item.src),
  photoCaptions: items.map(item => item.caption),
  photoIds: items.map(item => item.id)
})

const hasUnsentMedia = (answer?: Answer) =>
  Boolean(answer && (photoItems(answer).some(item => !item.id) || (answer.audio && !answer.audio.id)))

// Só o que ainda não subiu
const unsentMediaOf = (answer: Answer) => ({
  ...photoFields(photoItems(answer).filter(item => !item.id)),
  audio: answer.audio && !answer.audio.id ? answer.audio : undefined
})

// Mídia do servidor mais a que ainda está só no aparelho. URL que não for do storage é descartada.
// Legenda alterada aqui e ainda não enviada vale a daqui
const mergeMedia = (local: Answer | undefined, remote: ApiAnswer, keepLocalCaptions: boolean) => {
  const localCaptions = new Map(photoItems(local).flatMap(item => (item.id ? [[item.id, item.caption]] : [])))
  const fromServer: PhotoItem[] = remote.photos
    .filter(photo => isMediaId(photo.id) && isStorageUrl(photo.url))
    .map(photo => ({
      src: photo.url,
      id: photo.id,
      caption: keepLocalCaptions && localCaptions.has(photo.id) ? localCaptions.get(photo.id)! : photo.caption
    }))
  const serverAudio: ApiAudio | null =
    remote.audio && isMediaId(remote.audio.id) && isStorageUrl(remote.audio.url) ? remote.audio : null
  const localAudio = local?.audio && !local.audio.id ? local.audio : undefined

  return {
    ...photoFields([...fromServer, ...photoItems(local).filter(item => !item.id)]),
    audio: localAudio ?? (serverAudio ? { url: serverAudio.url, seconds: serverAudio.seconds, id: serverAudio.id } : undefined)
  }
}

// Guarda quando vence a primeira URL assinada (full: a lista é o livro inteiro)
const noteMediaExpiry = (bookId: string, remote: ApiAnswer[], full = true) => {
  const times = remote.flatMap(answer => [
    ...answer.photos.map(photo => Date.parse(photo.expiresAt)),
    ...(answer.audio ? [Date.parse(answer.audio.expiresAt)] : [])
  ])
  const current = full ? NaN : Date.parse(read<string>(bookKey(MEDIA_EXPIRES_KEY, bookId), ''))
  const earliest = Math.min(...times.filter(Number.isFinite), ...(Number.isFinite(current) ? [current] : []))

  try {
    if (Number.isFinite(earliest)) write(bookKey(MEDIA_EXPIRES_KEY, bookId), new Date(earliest).toISOString())
    else window.localStorage.removeItem(bookKey(MEDIA_EXPIRES_KEY, bookId))
  } catch {}
}

// Busca as respostas de novo quando as URLs das fotos e áudios estão para vencer (10 min de folga)
let refreshingMedia: Promise<void> | null = null

async function ensureFreshMedia(bookId: string | undefined) {
  if (!bookId) return

  const expiresAt = Date.parse(read<string>(bookKey(MEDIA_EXPIRES_KEY, bookId), ''))

  if (!Number.isFinite(expiresAt) || expiresAt - Date.now() > 10 * 60 * 1000) return

  refreshingMedia ??= syncAnswers(bookId)
    .catch(() => {})
    .finally(() => {
      refreshingMedia = null
    })
  await refreshingMedia
}

// Aplica a resposta que a API devolveu (fotos, áudio e legendas), mantendo o texto daqui e o que
// ainda não subiu. `without`: mídia daqui que já foi resolvida e não deve continuar como pendente
const adoptMediaResult = (bookId: string, remote: ApiAnswer | null, questionId: number, without?: string) => {
  const local = readAnswersOf(bookId)[questionId]
  const base: Answer = local ?? { questionId, text: remote?.text ?? '', photos: [], updatedAt: new Date().toISOString() }
  const cleaned: Answer = {
    ...base,
    ...photoFields(photoItems(base).filter(item => item.src !== without)),
    audio: base.audio?.url === without ? undefined : base.audio
  }
  const answer: Answer = remote
    ? { ...cleaned, ...mergeMedia(cleaned, remote, readCaptionsPending(bookId).has(questionId)) }
    : { ...cleaned, ...unsentMediaOf(cleaned) }

  if (remote) noteMediaExpiry(bookId, [remote], false)

  return writeAnswerOf(bookId, answer)
}

const mediaQueues = new Map<string, Promise<unknown>>()

const inMediaQueue = <T>(bookId: string, questionId: number, task: () => Promise<T>) => {
  const key = `${bookId}:${questionId}`
  const run = (mediaQueues.get(key) ?? Promise.resolve()).catch(() => {}).then(task)

  mediaQueues.set(key, run)
  void run
    .finally(() => {
      if (mediaQueues.get(key) === run) mediaQueues.delete(key)
    })
    .catch(() => {})

  return run
}

// Erro que não vai mudar tentando de novo: arquivo recusado, pergunta fora do livro, resposta já com mídia.
// Conexão, sessão vencida, limite de requisições e servidor fora do ar passam com o tempo
const isPermanent = (reason: unknown) =>
  reason instanceof ApiError &&
  [400, 404, 409, 413].includes(reason.status) &&
  !['ANSWER_BUSY', 'UPLOAD_MISSING'].includes(reason.code)

// Largura e altura da foto, para a diagramação do livro (só enquanto a página está aberta)
const photoSizes = new Map<string, { width: number; height: number }>()

// Sobe o que está só no aparelho e envia as legendas pendentes da pergunta.
// `justAdded`: a mídia que a pessoa acabou de pôr. Se ela for recusada de vez (formato, tamanho), sai do
// aparelho e a tela mostra o motivo. Mídia antiga que não passa (ex.: gravação longa de antes do limite de
// 10 s) nunca é apagada sozinha: continua no aparelho, como era antes do storage
function sendMedia(bookId: string, questionId: number, justAdded?: string) {
  return inMediaQueue(bookId, questionId, async () => {
    let failure: unknown
    const attempt = async (kind: MediaKind, src: string, seconds?: number) => {
      try {
        await uploadOne(bookId, questionId, kind, src, seconds, src === justAdded)
      } catch (reason) {
        if (!isPermanent(reason)) throw reason
        failure ??= reason
      }
    }

    for (const photo of photoItems(readAnswersOf(bookId)[questionId]).filter(item => !item.id)) {
      await attempt('photo', photo.src)
    }

    const audio = readAnswersOf(bookId)[questionId]?.audio

    if (audio && !audio.id) await attempt('audio', audio.url, audio.seconds)

    if (readCaptionsPending(bookId).has(questionId)) {
      for (const photo of photoItems(readAnswersOf(bookId)[questionId]).filter(item => item.id)) {
        const remote = await setMediaCaption(bookId, questionId, photo.id!, photo.caption)

        adoptMediaResult(bookId, remote, questionId)
      }
      writeCaptionsPending(bookId, questionId, false)
    }

    if (failure) throw failure

    return readAnswersOf(bookId)[questionId]
  })
}

async function uploadOne(
  bookId: string,
  questionId: number,
  kind: MediaKind,
  src: string,
  seconds: number | undefined,
  dropIfRefused: boolean
) {
  const stillHere = () => {
    const answer = readAnswersOf(bookId)[questionId]

    return kind === 'photo' ? Boolean(answer?.photos.includes(src)) : answer?.audio?.url === src
  }

  if (!stillHere()) return

  let result: Awaited<ReturnType<typeof uploadMedia>>

  try {
    result = await uploadMedia(bookId, questionId, { kind, dataUrl: src, seconds, ...photoSizes.get(src) })
  } catch (reason) {
    // Recusada de vez logo depois de adicionar: sai do aparelho e a tela mostra o motivo
    if (dropIfRefused && isPermanent(reason)) adoptMediaResult(bookId, null, questionId, src)
    throw reason
  }

  photoSizes.delete(src)

  // Removida enquanto subia: sai do servidor também
  if (!stillHere()) {
    const remote = await deleteMedia(bookId, questionId, result.mediaId).catch(() => undefined)

    if (remote !== undefined) adoptMediaResult(bookId, remote, questionId)

    return
  }

  const caption = photoItems(readAnswersOf(bookId)[questionId]).find(item => item.src === src)?.caption.trim()

  adoptMediaResult(bookId, result.answer, questionId, src)

  if (kind === 'photo' && caption) {
    adoptMediaResult(bookId, await setMediaCaption(bookId, questionId, result.mediaId, caption), questionId)
  }
}

// Todas as perguntas do livro com algo para subir, uma de cada vez. Para no primeiro erro de conexão
async function flushMedia(bookId: string) {
  const answers = readAnswersOf(bookId)
  const captions = readCaptionsPending(bookId)
  const questionIds = Object.values(answers)
    .filter(answer => hasUnsentMedia(answer) || captions.has(answer.questionId))
    .map(answer => answer.questionId)

  for (const questionId of questionIds) {
    try {
      await sendMedia(bookId, questionId)
    } catch (reason) {
      if (!isPermanent(reason)) return
    }
  }
}

// Tudo o que está só no aparelho: texto e mídia
async function flushBook(bookId: string) {
  await flushPendingAnswers(bookId)
  await flushMedia(bookId)
}

// Depois de sair, o que o servidor já guarda (respostas, URLs de fotos e áudio) não fica neste navegador.
// O que ainda não subiu fica, para não se perder: sobe quando a pessoa entrar de novo
const forgetServerCopies = () => {
  try {
    readBooks().forEach(book => {
      const key = bookKey(ANSWERS_KEY, book.id)
      const pending = readPending(book.id)
      const captions = readCaptionsPending(book.id)
      const keep = Object.values(readAnswersOf(book.id)).filter(
        answer => pending.has(answer.questionId) || captions.has(answer.questionId) || hasUnsentMedia(answer)
      )

      if (keep.length) write(key, Object.fromEntries(keep.map(answer => [answer.questionId, answer])))
      else window.localStorage.removeItem(key)
      window.localStorage.removeItem(bookKey(MEDIA_EXPIRES_KEY, book.id))
    })
  } catch {}
}

// Mede a primeira foto/voz da resposta como a primeira resposta (igual ao texto)
const measureMedia = (before: Answer | undefined, after: Answer, changes: AnswerChanges) => {
  if (!isAnswered(before) && isAnswered(after)) void measureNewAnswer(changes)
}

const requireBook = () => {
  const bookId = activeBookId()

  if (!bookId) throw new Error('Crie um livro antes de responder.')

  return bookId
}

// Erro de conexão vira o aviso de "salvo aqui"; os outros seguem com a mensagem da API
const asSaveError = (reason: unknown) =>
  reason instanceof ApiError && (reason.status === 0 || reason.status === 429 || reason.status >= 500)
    ? new Error(SAVED_HERE)
    : reason

export async function addPhoto(questionId: number, photo: { dataUrl: string; width: number; height: number }) {
  const bookId = requireBook()
  const before = readAnswersOf(bookId)[questionId]
  const base = before ?? { questionId, text: '', photos: [], updatedAt: '' }
  const answer = writeAnswerOf(bookId, {
    ...base,
    ...photoFields([...photoItems(base), { src: photo.dataUrl, caption: '', id: null }]),
    updatedAt: new Date().toISOString()
  })

  photoSizes.set(photo.dataUrl, { width: photo.width, height: photo.height })
  measureMedia(before, answer, { photos: answer.photos })

  try {
    return (await sendMedia(bookId, questionId, photo.dataUrl)) ?? answer
  } catch (reason) {
    throw asSaveError(reason)
  }
}

export async function addAudio(questionId: number, recording: AudioRecording) {
  const bookId = requireBook()
  const before = readAnswersOf(bookId)[questionId]
  const base = before ?? { questionId, text: '', photos: [], updatedAt: '' }
  const answer = writeAnswerOf(bookId, {
    ...base,
    audio: { url: recording.url, seconds: recording.seconds },
    updatedAt: new Date().toISOString()
  })

  measureMedia(before, answer, { audio: answer.audio })

  try {
    return (await sendMedia(bookId, questionId, recording.url)) ?? answer
  } catch (reason) {
    throw asSaveError(reason)
  }
}

const OFFLINE_REMOVE = 'Sem conexão. Para remover, conecte-se à internet e tente de novo.'

export async function removePhoto(questionId: number, index: number): Promise<Answer | undefined> {
  const bookId = requireBook()
  const target = photoItems(readAnswersOf(bookId)[questionId])[index]

  if (!target) return readAnswersOf(bookId)[questionId]

  // Ainda não subiu: sai daqui (se estiver subindo agora, o envio percebe e apaga no servidor)
  if (!target.id) return adoptMediaResult(bookId, null, questionId, target.src)

  try {
    const remote = await inMediaQueue(bookId, questionId, () => deleteMedia(bookId, questionId, target.id!))

    return adoptMediaResult(bookId, remote, questionId, target.src)
  } catch (reason) {
    if (reason instanceof ApiError && reason.code === 'MEDIA_NOT_FOUND') {
      return adoptMediaResult(bookId, null, questionId, target.src)
    }
    throw reason instanceof ApiError && reason.status === 0 ? new Error(OFFLINE_REMOVE) : reason
  }
}

export async function removeAudio(questionId: number): Promise<Answer | undefined> {
  const bookId = requireBook()
  const audio = readAnswersOf(bookId)[questionId]?.audio

  if (!audio) return readAnswersOf(bookId)[questionId]
  if (!audio.id) return adoptMediaResult(bookId, null, questionId, audio.url)

  try {
    const remote = await inMediaQueue(bookId, questionId, () => deleteMedia(bookId, questionId, audio.id!))

    return adoptMediaResult(bookId, remote, questionId, audio.url)
  } catch (reason) {
    if (reason instanceof ApiError && reason.code === 'MEDIA_NOT_FOUND') {
      return adoptMediaResult(bookId, null, questionId, audio.url)
    }
    throw reason instanceof ApiError && reason.status === 0 ? new Error(OFFLINE_REMOVE) : reason
  }
}

// Legenda: salva aqui na hora e na API em seguida (sem conexão, vai depois)
export async function setPhotoCaption(questionId: number, index: number, caption: string) {
  const bookId = requireBook()
  const answer = readAnswersOf(bookId)[questionId]
  const items = photoItems(answer)

  if (!answer || !items[index]) return

  writeAnswerOf(bookId, {
    ...answer,
    ...photoFields(items.map((item, itemIndex) => (itemIndex === index ? { ...item, caption } : item)))
  })

  // Foto que ainda não subiu leva a legenda junto quando subir
  if (!items[index].id) return

  writeCaptionsPending(bookId, questionId, true)

  try {
    await sendMedia(bookId, questionId)
  } catch (reason) {
    throw asSaveError(reason)
  }
}

// Mídia de outro livro (ou da cópia de segurança) como data URL, para subir de novo como nova
async function toPortableAnswer(answer: Answer): Promise<Answer> {
  const photos = await Promise.all(
    photoItems(answer).map(item =>
      mediaToDataUrl(item.src, 'photo')
        .then(src => ({ src, caption: item.caption, id: null }))
        .catch(() => null)
    )
  )
  const audio = answer.audio
    ? await mediaToDataUrl(answer.audio.url, 'audio')
        .then(url => ({ url, seconds: answer.audio!.seconds }))
        .catch(() => undefined)
    : undefined

  return { ...answer, ...photoFields(photos.filter(item => item !== null)), audio }
}

// ─── Catálogo na API ─────────────────────────────────────────────────────────
// Guardado no aparelho com a ETag: ao abrir o app, a API só manda de novo se a versão mudou (304)

type CachedCatalog = { etag?: string; chapters: BankChapter[] }

const toBank = (catalog: ApiCatalog): BankChapter[] =>
  catalog.chapters.map(chapter => ({
    id: chapter.id,
    title: chapter.title,
    ...(chapter.titleFor && { titleFor: chapter.titleFor }),
    questions: chapter.questions.map(question => ({
      id: question.id,
      text: question.text,
      ...(question.textFor && { textFor: question.textFor }),
      ...(question.roles && { roles: question.roles }),
      ...(question.needs && { needs: question.needs }),
      ...(question.optional && { optional: true }),
      ...(question.aboutRecipient && { aboutRecipient: true })
    }))
  }))

async function loadCatalog() {
  const cached = read<CachedCatalog | null>(CATALOG_KEY, null)

  if (cached) setBank(cached.chapters)

  try {
    const result = await apiGetIfChanged<ApiCatalog>('/catalog', cached?.etag)

    if (!result.changed) return

    const chapters = toBank(result.data)

    setBank(chapters)
    write(CATALOG_KEY, { etag: result.etag, chapters } satisfies CachedCatalog)
  } catch {
    // Sem a API, segue com o catálogo guardado ou com o embutido no app
  }
}

// Livro impresso pela gráfica parceira: enquanto o pedido não existe, guardamos quem quer ser avisado.
// Com o backend, esta função vai para uma lista própria (não a dos interessados no lançamento)
export async function getPrintInterest(): Promise<string | null> {
  return read<string | null>(bookKey(PRINT_INTEREST_KEY), null)
}

export async function registerPrintInterest(): Promise<string> {
  const when = new Date().toISOString()

  write(bookKey(PRINT_INTEREST_KEY), when)

  return when
}

// Perguntas marcadas para voltar depois (buscar uma foto, lembrar melhor). A mais recente vem primeiro
export async function getBookmarks(): Promise<number[]> {
  return read<number[]>(bookKey(BOOKMARKS_KEY), [])
}

export async function setBookmark(questionId: number, marked: boolean): Promise<number[]> {
  const rest = read<number[]>(bookKey(BOOKMARKS_KEY), []).filter(id => id !== questionId)
  const next = marked ? [questionId, ...rest] : rest

  write(bookKey(BOOKMARKS_KEY), next)

  return next
}

export async function getBook(user: User): Promise<Book> {
  const id = user.activeBookId

  await ensureFreshMedia(id)

  const chapters = await getChapters(user)
  const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, id), {})
  const collaborators = read<Collaborator[]>(bookKey(COLLABORATORS_KEY, id), [])
  const contributions = read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY, id), [])
  const nameOf = (id: string) => collaborators.find(collaborator => collaborator.id === id)?.name ?? 'Convidado'
  const relationOf = (id: string) => collaborators.find(collaborator => collaborator.id === id)?.relation

  const approvedNames = contributions
    .filter(item => item.approved && item.text.trim())
    .map(item => nameOf(item.collaboratorId))

  return {
    title: user.coverTitle?.trim() || DEFAULT_COVER_TITLE,
    author: user.bookName?.trim() || user.name,
    dedication: user.dedication?.trim() || undefined,
    coverColor: user.coverColor ?? 'verde',
    coverPhoto: user.coverPhoto,
    paper: user.paper ?? DEFAULT_PAPER,
    photoCorners: user.photoCorners ?? 'couro',
    year: new Date().getFullYear(),
    contributors: [...new Set(approvedNames)],
    // Os capítulos sem nenhuma resposta saem do livro e os que ficam são numerados em sequência: 1, 2, 3
    chapters: chapters
      .map(chapter => ({
        id: chapter.id,
        number: 0,
        title: chapter.title,
        entries: chapter.questions
          .map(question => ({
            question,
            answer: isAnswered(answers[question.id]) ? answers[question.id] : undefined,
            contributions: contributions
              .filter(item => item.questionId === question.id && item.approved && item.text.trim())
              .map(item => ({
                name: nameOf(item.collaboratorId),
                relation: relationOf(item.collaboratorId),
                text: item.text
              }))
          }))
          .filter(entry => entry.answer || entry.contributions.length)
      }))
      .filter(chapter => chapter.entries.length > 0)
      .map((chapter, index) => ({ ...chapter, number: index + 1 }))
  }
}

// Links de leitores, colaboradores e voz valem para o livro em que foram criados, aberto ou não
const findInBooks = <T>(key: string, match: (item: T) => boolean) => {
  for (const book of readBooks()) {
    const item = read<T[]>(bookKey(key, book.id), []).find(match)

    if (item) return { book, item }
  }

  return undefined
}

// O dono visto a partir de um livro específico, para montar aquele livro
const ownerOf = async (bookId: string) => {
  const owner = rawUser()

  return owner ? withActiveBook({ ...owner, activeBookId: bookId }) : null
}

export async function getShares(): Promise<Share[]> {
  return read<Share[]>(bookKey(SHARES_KEY), [])
}

export async function addShare({ name, email }: { name: string; email: string }): Promise<Share> {
  const share: Share = {
    id: crypto.randomUUID(),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    token: newToken(),
    createdAt: new Date().toISOString()
  }

  if (!write(bookKey(SHARES_KEY), [...read<Share[]>(bookKey(SHARES_KEY), []), share])) {
    throw new Error('Não foi possível salvar o convite.')
  }

  return share
}

export async function removeShare(id: string) {
  write(
    bookKey(SHARES_KEY),
    read<Share[]>(bookKey(SHARES_KEY), []).filter(share => share.id !== id)
  )
}

// Leitura por convidado. Simulado: só funciona no mesmo navegador de quem escreveu
export async function getSharedBook(token: string): Promise<{ book: Book; reader: Share } | null> {
  const found = findInBooks<Share>(SHARES_KEY, share => share.token === token)
  const owner = found && (await ownerOf(found.book.id))

  if (!found || !owner) return null

  return { book: await getBook(owner), reader: found.item }
}

// Link de cada voz, para o QR code do livro impresso: um código por resposta, que não muda
// e não revela nada além daquele áudio
export async function getAudioLinks(questionIds: number[]): Promise<Record<number, string>> {
  const links = read<Record<number, string>>(bookKey(AUDIO_LINKS_KEY), {})
  const missing = questionIds.filter(id => !links[id])

  if (missing.length) {
    missing.forEach(id => (links[id] = newToken()))
    write(bookKey(AUDIO_LINKS_KEY), links)
  }

  return Object.fromEntries(questionIds.map(id => [id, links[id]]))
}

// Quem aponta a câmera para o QR code ouve a voz. Simulado: só funciona no mesmo navegador de quem escreveu
export async function getSharedAudio(
  token: string
): Promise<{ author: string; question: string; audio: AudioRecording } | null> {
  const found = readBooks()
    .map(book => ({
      book,
      entry: Object.entries(read<Record<number, string>>(bookKey(AUDIO_LINKS_KEY, book.id), {})).find(
        ([, link]) => link === token
      )
    }))
    .find(item => item.entry)
  const owner = found && (await ownerOf(found.book.id))

  if (!found?.entry || !owner) return null

  const questionId = Number(found.entry[0])
  const audio = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, found.book.id), {})[questionId]?.audio
  const question = (await getChapters(owner)).flatMap(chapter => chapter.questions).find(item => item.id === questionId)

  if (!audio || !question) return null

  return { author: owner.bookName?.trim() || owner.name, question: question.text, audio }
}

// Avise-me de novos papéis. Simulado: no backend vira uma tabela para contar os votos
export async function getRoleRequest(email: string): Promise<RoleRequest | undefined> {
  return read<RoleRequest[]>(ROLE_REQUESTS_KEY, []).find(request => request.email === email)
}

export async function requestRole(email: string, role: string): Promise<RoleRequest> {
  const request: RoleRequest = { role, email, createdAt: new Date().toISOString() }
  const others = read<RoleRequest[]>(ROLE_REQUESTS_KEY, []).filter(item => item.email !== email)

  if (!write(ROLE_REQUESTS_KEY, [...others, request])) throw new Error('Não foi possível salvar o pedido.')

  return request
}

// Colaboradores. Simulado: convites não enviam e-mail e o link só abre neste navegador
const newToken = () => crypto.randomUUID().replace(/-/g, '')

export async function getCollaborators(): Promise<Collaborator[]> {
  return read<Collaborator[]>(bookKey(COLLABORATORS_KEY), [])
}

// Convida para uma pergunta; se a pessoa já colabora, só libera mais essa pergunta
export async function inviteCollaborator({
  name,
  email,
  relation,
  questionId,
  message
}: {
  name: string
  email: string
  relation?: string
  questionId: number
  message?: string
}): Promise<Collaborator> {
  const collaborators = read<Collaborator[]>(bookKey(COLLABORATORS_KEY), [])
  const normalized = email.trim().toLowerCase()
  const existing = collaborators.find(collaborator => collaborator.email === normalized)

  const collaborator: Collaborator = existing
    ? {
        ...existing,
        message: message ?? existing.message,
        relation: relation?.trim() || existing.relation,
        questionIds: [...new Set([...existing.questionIds, questionId])]
      }
    : {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: normalized,
        ...(relation?.trim() && { relation: relation.trim() }),
        token: newToken(),
        questionIds: [questionId],
        message,
        createdAt: new Date().toISOString()
      }

  const next = existing
    ? collaborators.map(item => (item.id === existing.id ? collaborator : item))
    : [...collaborators, collaborator]

  if (!write(bookKey(COLLABORATORS_KEY), next)) throw new Error('Não foi possível salvar o convite.')

  return collaborator
}

// Tira o acesso a uma pergunta; a resposta já dada continua até você apagar
export async function removeCollaboratorFromQuestion(collaboratorId: string, questionId: number) {
  write(
    bookKey(COLLABORATORS_KEY),
    read<Collaborator[]>(bookKey(COLLABORATORS_KEY), []).map(collaborator =>
      collaborator.id === collaboratorId
        ? { ...collaborator, questionIds: collaborator.questionIds.filter(id => id !== questionId) }
        : collaborator
    )
  )
}

// Remove a pessoa de vez: o link deixa de funcionar e as respostas dela saem do livro
export async function removeCollaborator(collaboratorId: string) {
  write(
    bookKey(COLLABORATORS_KEY),
    read<Collaborator[]>(bookKey(COLLABORATORS_KEY), []).filter(collaborator => collaborator.id !== collaboratorId)
  )
  write(
    bookKey(CONTRIBUTIONS_KEY),
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), []).filter(item => item.collaboratorId !== collaboratorId)
  )
}

export async function getContributions(questionId?: number): Promise<Contribution[]> {
  const contributions = read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), [])

  return questionId === undefined ? contributions : contributions.filter(item => item.questionId === questionId)
}

export async function setContributionApproval(contributionId: string, approved: boolean) {
  write(
    bookKey(CONTRIBUTIONS_KEY),
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), []).map(item =>
      item.id === contributionId ? { ...item, approved } : item
    )
  )
}

// O autor corrige o texto de um convidado: continua aprovado ou não, como estava
export async function updateContributionText(contributionId: string, text: string) {
  const ok = write(
    bookKey(CONTRIBUTIONS_KEY),
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), []).map(item =>
      item.id === contributionId ? { ...item, text, updatedAt: new Date().toISOString() } : item
    )
  )

  if (!ok) throw new Error('Não foi possível salvar.')
}

// O autor pede para o convidado refazer a resposta: o recado aparece para o convidado, acima da pergunta
export async function requestContributionRevision(contributionId: string, message: string) {
  const ok = write(
    bookKey(CONTRIBUTIONS_KEY),
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), []).map(item =>
      item.id === contributionId
        ? { ...item, revisionRequest: { message: message.trim(), requestedAt: new Date().toISOString() } }
        : item
    )
  )

  if (!ok) throw new Error('Não foi possível salvar.')
}

export async function deleteContribution(contributionId: string) {
  write(
    bookKey(CONTRIBUTIONS_KEY),
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY), []).filter(item => item.id !== contributionId)
  )
}

// Visão do convidado: nunca inclui as respostas de quem convidou
export async function getCollaboratorView(token: string): Promise<CollaboratorView | null> {
  const found = findInBooks<Collaborator>(COLLABORATORS_KEY, item => item.token === token)
  const owner = found && (await ownerOf(found.book.id))

  if (!found || !owner) return null

  const collaborator = found.item

  const questions = (await getChapters(owner))
    .flatMap(chapter => chapter.questions)
    .filter(question => collaborator.questionIds.includes(question.id))

  const contributions = Object.fromEntries(
    read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY, found.book.id), [])
      .filter(item => item.collaboratorId === collaborator.id)
      .map(item => [item.questionId, item])
  )

  return { collaborator, ownerName: owner.bookName?.trim() || owner.name, questions, contributions }
}

export async function saveContribution(token: string, questionId: number, text: string): Promise<Contribution> {
  const found = findInBooks<Collaborator>(COLLABORATORS_KEY, item => item.token === token)
  const collaborator = found?.item

  if (!found || !collaborator || !collaborator.questionIds.includes(questionId)) {
    throw new Error('Você não tem mais acesso a esta pergunta.')
  }

  const key = bookKey(CONTRIBUTIONS_KEY, found.book.id)
  const contributions = read<Contribution[]>(key, [])
  const current = contributions.find(item => item.collaboratorId === collaborator.id && item.questionId === questionId)
  const unchanged = current?.text === text
  const contribution: Contribution = {
    id: current?.id ?? crypto.randomUUID(),
    collaboratorId: collaborator.id,
    questionId,
    text,
    approved: unchanged ? current.approved : false,
    updatedAt: new Date().toISOString(),
    // Mudou o texto: o pedido para refazer foi atendido
    ...(unchanged && current.revisionRequest && { revisionRequest: current.revisionRequest })
  }

  const next = current
    ? contributions.map(item => (item.id === current.id ? contribution : item))
    : [...contributions, contribution]

  if (!write(key, next)) throw new Error('Não foi possível salvar.')

  return contribution
}

// Cópia de segurança: tudo o que a pessoa tem no app num arquivo só, para guardar e importar de volta
// (em Configurações) ou levar embora antes de excluir a conta. A versão deixa cópias antigas
// continuarem funcionando quando o formato mudar
const BACKUP_VERSION = 1

type BackupBook = UserBook & {
  answers?: Record<number, Answer>
  bookmarks?: number[]
  collaborators?: Collaborator[]
  contributions?: Contribution[]
  readers?: Share[]
  audioLinks?: Record<number, string>
  printInterest?: string | null
}

export type Backup = { app?: string; version?: number; exportedAt: string; user: User | null; books: BackupBook[] }

export type BackupSummary = {
  exportedAt: string
  books: number
  answers: number
  voices: number
  photos: number
  bookTitles: string[]
}

// Chave de cada parte do livro e o campo correspondente no arquivo
const BACKUP_FIELDS = [
  [ANSWERS_KEY, 'answers'],
  [BOOKMARKS_KEY, 'bookmarks'],
  [COLLABORATORS_KEY, 'collaborators'],
  [CONTRIBUTIONS_KEY, 'contributions'],
  [SHARES_KEY, 'readers'],
  [AUDIO_LINKS_KEY, 'audioLinks'],
  [PRINT_INTEREST_KEY, 'printInterest']
] as const

export async function exportMyData(): Promise<Backup> {
  const books: BackupBook[] = []

  for (const book of readBooks()) {
    const copy: BackupBook = { ...book }

    BACKUP_FIELDS.forEach(([key, field]) => {
      const value = read<unknown>(bookKey(key, book.id), null)

      if (value !== null) Object.assign(copy, { [field]: value })
    })

    // Fotos e voz vão dentro do arquivo: as URLs do storage vencem em horas e só abrem com sessão
    if (copy.answers) {
      if (Object.values(copy.answers).some(answer => photoItems(answer).some(item => item.id) || answer.audio?.id)) {
        await syncAnswers(book.id).catch(() => {})
        copy.answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, book.id), copy.answers)
      }

      const answers = await Promise.all(Object.values(copy.answers).map(toPortableAnswer))

      copy.answers = Object.fromEntries(
        answers.map(answer => {
          // Ids do servidor não servem fora daqui: na volta, tudo sobe como mídia nova
          const portable: Answer = { ...answer }

          delete portable.photoIds

          return [answer.questionId, portable]
        })
      )
    }

    books.push(copy)
  }

  return {
    app: 'la-vem-historia',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    user: rawUser(),
    books
  }
}

// Lê o arquivo escolhido e confere se é mesmo uma cópia do Lá Vem História, antes de mexer em nada
export function parseBackup(text: string): Backup {
  let data: Backup

  try {
    data = JSON.parse(text) as Backup
  } catch {
    throw new Error('Este arquivo não é uma cópia do Lá Vem História.')
  }

  if (!data || !Array.isArray(data.books) || !data.books.every(book => book && typeof book.id === 'string')) {
    throw new Error('Este arquivo não é uma cópia do Lá Vem História.')
  }

  if ((data.version ?? 1) > BACKUP_VERSION) {
    throw new Error('Esta cópia foi feita por uma versão mais nova do app. Atualize a página e tente de novo.')
  }

  return data
}

export function summarizeBackup(backup: Backup): BackupSummary {
  const answers = backup.books.flatMap(book => Object.values(book.answers ?? {})).filter(answer => isAnswered(answer))

  return {
    exportedAt: backup.exportedAt,
    books: backup.books.length,
    answers: answers.length,
    voices: answers.filter(answer => answer.audio).length,
    photos: answers.reduce((total, answer) => total + (answer.photos?.length ?? 0), 0),
    bookTitles: backup.books.map(book => bookTitle({ recipientName: book.recipientName ?? '', recipientGender: book.recipientGender }))
  }
}

// Juntar: os livros da cópia entram ao lado dos que já existem (com id novo se o mesmo livro já estiver aqui).
// Substituir: os livros daqui saem e a conta fica como estava na cópia, mantendo o e-mail de quem está entrando.
// Se faltar espaço no meio do caminho, tudo volta ao que era antes: nunca fica pela metade
// Restaurar precisa recriar livros e respostas pela API (respeitando as vagas): volta quando essa rota
// existir. Baixar a cópia (exportMyData) continua funcionando
export const RESTORE_AVAILABLE = false

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function restoreBackup(_backup: Backup, _mode: 'juntar' | 'substituir'): Promise<User> {
  throw new Error('Restaurar uma cópia volta em breve. Baixar a cópia continua funcionando.')
}

// Exclusão definitiva: conta, respostas, convites e links somem juntos. No navegador, sai tudo o que é do
// Lá Vem História, inclusive a assinatura simulada, a nota fiscal e as sessões de pagamento
export async function deleteAccount() {
  // Apaga a conta e encerra todas as sessões no servidor antes de limpar o navegador
  await apiFetch('/me', { method: 'DELETE' })

  try {
    Object.keys(window.localStorage)
      .filter(key => key.startsWith('lvh:'))
      .forEach(key => window.localStorage.removeItem(key))
  } catch {}

  forgetSession()
}
