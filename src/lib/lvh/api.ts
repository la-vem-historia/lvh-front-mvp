// Camada de dados do app. A conta (login, sessão, nome) já vem do backend quando
// NEXT_PUBLIC_API_URL está definida; livros, respostas e o resto ainda ficam no localStorage do
// navegador e vão migrando para o backend aos poucos, só trocando o miolo destas funções.

import {
  API_URL,
  ApiError,
  apiFetch,
  apiGetIfChanged,
  hasBackend,
  type ApiAnswer,
  type ApiBook,
  type ApiCatalog,
  type ApiMe,
  type ApiUser
} from './backend'
import { bookTitle, DEFAULT_COVER_TITLE } from './livros'
import { chaptersFor, setBank, type BankChapter } from './perguntas'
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

const USER_KEY = 'lvh:user'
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

// Tudo o que é de um livro (respostas, leitores, colaboradores, voz) fica numa chave com o id dele
const PER_BOOK_KEYS = [
  ANSWERS_KEY,
  PENDING_ANSWERS_KEY,
  BOOKMARKS_KEY,
  SHARES_KEY,
  COLLABORATORS_KEY,
  CONTRIBUTIONS_KEY,
  AUDIO_LINKS_KEY,
  PRINT_INTEREST_KEY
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

// Campos que vêm do livro ativo: nunca ficam guardados no usuário
const BOOK_FIELDS = [
  'activeBook',
  'profile',
  'coverTitle',
  'bookName',
  'dedication',
  'coverColor',
  'coverPhoto',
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

// Antes havia um livro só, guardado no próprio usuário. Na primeira leitura, a conta vira o
// primeiro livro e as chaves antigas passam a ter o id dele
const migrateToBooks = () => {
  try {
    if (window.localStorage.getItem(BOOKS_KEY) !== null) return
  } catch {
    return
  }

  const legacy = read<User | null>(USER_KEY, null)

  if (!legacy?.profile) {
    write(BOOKS_KEY, [])

    return
  }

  const book: UserBook = {
    id: crypto.randomUUID(),
    role: legacy.profile as Role,
    recipientName: '',
    recipientGender: 'menino',
    bookName: legacy.bookName,
    dedication: legacy.dedication,
    coverColor: legacy.coverColor,
    coverPhoto: legacy.coverPhoto,
    createdAt: new Date().toISOString()
  }

  PER_BOOK_KEYS.forEach(key => {
    try {
      const value = window.localStorage.getItem(key)

      if (value !== null) {
        window.localStorage.setItem(`${key}:${book.id}`, value)
        window.localStorage.removeItem(key)
      }
    } catch {}
  })

  write(BOOKS_KEY, [book])
  saveUser({ ...legacy, activeBookId: book.id })
}

const readBooks = () => {
  migrateToBooks()

  return read<UserBook[]>(BOOKS_KEY, [])
}

const rawUser = () => {
  migrateToBooks()

  return read<User | null>(USER_KEY, null)
}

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
    onboarded: Boolean(book)
  }
}

const activeBookId = () => {
  const user = rawUser()

  return user ? withActiveBook(user).activeBookId : undefined
}

const bookKey = (key: string, bookId = activeBookId()) => `${key}:${bookId ?? 'sem-livro'}`

const normalizeEmail = (email: string) => email.trim().toLowerCase()

const findAccount = (email: string) => {
  const current = read<User | null>(USER_KEY, null)

  return read<Record<string, User>>(ACCOUNTS_KEY, {})[email] ?? (current?.email === email ? current : undefined)
}

export type LoginResult = { user: User; isNew: boolean }

// ─── Cache local da API ──────────────────────────────────────────────────────
// Com backend, o servidor é a fonte da verdade e o localStorage é um espelho dele: o app lê daqui
// (instantâneo, sem rede), toda mudança passa pela API e a resposta substitui o que estava aqui.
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
// E-mail, nome, livro aberto e vagas valem os do servidor
const adoptRemoteUser = (remote: ApiUser, books?: ApiBook[]): User => {
  if (books) cacheBooks(books)

  const local = findAccount(remote.email)
  const user: User = {
    ...local,
    email: remote.email,
    name: remote.name ?? local?.name ?? nameFromEmail(remote.email),
    providers: remote.providers.length ? remote.providers : local?.providers,
    activeBookId: remote.activeBookId ?? undefined,
    extraSlots: Math.max(0, remote.slots.total - 1)
  }

  saveUser(user)

  return withActiveBook(user)
}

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

const forgetSession = () => {
  try {
    window.localStorage.removeItem(USER_KEY)
  } catch {}
}

// Login sem senha: a pessoa só informa o e-mail e nós decidimos se é conta nova ou existente.
// A resposta do servidor é a mesma exista a conta ou não (ninguém descobre quem é cliente), então
// isNew aqui é só um palpite pelo que este navegador conhece
export async function sendLoginCode(email: string): Promise<{ isNew: boolean }> {
  if (hasBackend) await apiFetch('/auth/email/start', { method: 'POST', body: { email } })

  return { isNew: !findAccount(normalizeEmail(email)) }
}

// Sem backend (protótipo), qualquer código de 6 números vale
export async function verifyLoginCode(email: string, code: string): Promise<LoginResult> {
  if (!/^\d{6}$/.test(code)) throw new Error('O código tem 6 números. Confira o e-mail que enviamos.')

  if (hasBackend) {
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

  const address = normalizeEmail(email)
  const existing = findAccount(address)
  const user = existing ?? { email: address, name: nameFromEmail(address) }

  saveUser(user)

  return { user: withActiveBook(user), isNew: !existing }
}

// Contas de exemplo no lugar do OAuth de cada serviço (só no modo protótipo, sem backend)
const providerProfiles: Record<LoginProvider, { email: string; name: string }> = {
  google: { email: 'maria.oliveira@gmail.com', name: 'Maria' },
  apple: { email: 'maria.oliveira@icloud.com', name: 'Maria' },
  facebook: { email: 'maria.oliveira@facebook.com', name: 'Maria' }
}

const providerNames: Record<LoginProvider, string> = { google: 'Google', apple: 'Apple', facebook: 'Facebook' }

// Com backend, entrar com Google sai do site: a API leva ao Google e, na volta, abre a sessão no
// cookie e devolve a pessoa para returnTo. A promessa não resolve porque a página é trocada
export async function signInWithProvider(provider: LoginProvider, returnTo = '/app'): Promise<LoginResult> {
  if (hasBackend) {
    if (provider !== 'google') {
      throw new Error(`Entrar com ${providerNames[provider]} chega em breve. Use o Google ou o código por e-mail.`)
    }

    window.location.assign(`${API_URL}/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`)

    return new Promise<LoginResult>(() => {})
  }

  const profile = providerProfiles[provider]
  const existing = findAccount(profile.email)
  const user = { ...(existing ?? profile), providers: [...new Set([...(existing?.providers ?? []), provider])] }

  saveUser(user)

  return { user: withActiveBook(user), isNew: !existing }
}

export type { LoginProvider }

// Todas as perguntas de um papel, na ordem do livro
const questionsFor = (role: string | undefined) => chaptersFor(role).flatMap(chapter => chapter.questions)

// Respostas que só existem para um papel (ex.: perguntas de pai). Trocar de papel apaga essas respostas
const profileOnlyAnswered = (profile: string | undefined, answers: Record<number, Answer>) =>
  questionsFor(profile)
    .filter(question => question.profile && isAnswered(answers[question.id]))
    .map(question => question.id)

export async function countProfileOnlyAnswers(profile: string | undefined): Promise<number> {
  return profileOnlyAnswered(profile, read<Record<number, Answer>>(bookKey(ANSWERS_KEY), {})).length
}

// Troca o papel do livro aberto. As respostas que só existem para o papel antigo são apagadas
export async function changeProfile(profile: string): Promise<User> {
  const current = await getCurrentUser()

  if (!current?.activeBook) throw new Error('Sessão expirada. Entre de novo.')

  const key = bookKey(ANSWERS_KEY, current.activeBook.id)
  const answers = read<Record<number, Answer>>(key, {})
  const lost = profileOnlyAnswered(current.profile, answers)

  if (current.profile !== profile && lost.length) {
    write(key, Object.fromEntries(Object.entries(answers).filter(([id]) => !lost.includes(Number(id)))))
  }

  await updateBook(current.activeBook.id, { role: profile as Role })

  return (await getCurrentUser()) as User
}

export async function signOut() {
  // Encerra a sessão no servidor (o cookie para de valer); se a rede falhar, sai do mesmo jeito
  if (hasBackend) await apiFetch('/auth/logout', { method: 'POST' }).catch(() => {})

  forgetSession()
}

// Confere com o servidor se a sessão ainda vale (o cookie é HttpOnly, só a API sabe) e traz a conta
// atualizada. Sessão vencida ou encerrada em outro aparelho: devolve null e quem chamou manda
// para /entrar. Sem conexão: segue com o que o navegador já tem
export async function syncSession(): Promise<User | null> {
  if (!hasBackend) return getCurrentUser()

  try {
    const [{ user, books }] = await Promise.all([apiFetch<ApiMe>('/me'), loadCatalog()])
    const current = adoptRemoteUser(user, books)

    if (current.activeBookId) await syncAnswers(current.activeBookId)

    return current
  } catch (reason) {
    if (reason instanceof ApiError && reason.status === 401) {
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

  const { profile, coverTitle, bookName, dedication, coverColor, coverPhoto, ...accountChanges } = changes

  // Ter livro é o que conta como onboarding feito; não é um campo da conta
  delete accountChanges.onboarded

  // O nome é da conta no servidor; o resto da conta ainda fica só no navegador
  if (hasBackend && typeof accountChanges.name === 'string' && accountChanges.name.trim()) {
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
    ...('coverPhoto' in changes && { coverPhoto })
  }
  const bookId = withActiveBook(current).activeBookId

  if (Object.keys(bookChanges).length) {
    if (bookId) await updateBook(bookId, bookChanges)
    // Onboarding antigo (app mobile): escolhe só o papel, sem dizer para quem é o livro
    else if (profile) await createBook({ role: profile as Role, recipientName: '', recipientGender: 'menino' })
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

  if (hasBackend) {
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

    // Respostas ainda moram no navegador: a cópia continua local, agora com o id do servidor
    if (copyFrom) {
      const now = new Date().toISOString()
      const copied = Object.fromEntries(
        copyableAnswers(copyFrom, book.role).map(answer => [answer.questionId, { ...answer, updatedAt: now }])
      )

      if (!write(bookKey(ANSWERS_KEY, book.id), copied)) {
        await apiFetch(`/books/${book.id}`, { method: 'DELETE' }).catch(() => {})
        saveBooks(readBooks().filter(item => item.id !== book.id))
        throw new Error('Não deu para copiar as respostas: o espaço do navegador acabou.')
      }

      // As copiadas sobem para a API aos poucos, sem segurar a tela
      writePending(book.id, Object.keys(copied).map(Number))
      void flushPendingAnswers(book.id)
    }

    return adoptRemoteUser(created.user)
  }

  if (!(await hasFreeSlot())) {
    throw new Error('Todas as vagas estão em uso. Conclua um livro ou adicione uma vaga.')
  }

  const book: UserBook = {
    ...input,
    recipientName: input.recipientName.trim(),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    status: 'em-andamento'
  }

  saveBooks([...readBooks(), book])

  if (copyFrom) {
    const now = new Date().toISOString()
    const copied = Object.fromEntries(
      copyableAnswers(copyFrom, book.role).map(answer => [answer.questionId, { ...answer, updatedAt: now }])
    )

    if (!write(bookKey(ANSWERS_KEY, book.id), copied)) {
      saveBooks(readBooks().filter(item => item.id !== book.id))
      throw new Error('Não deu para copiar as respostas: o espaço do navegador acabou.')
    }
  }

  saveUser({ ...user, activeBookId: book.id })

  return withActiveBook({ ...user, activeBookId: book.id })
}

export async function updateBook(id: string, changes: UserBookChanges): Promise<UserBook> {
  if (hasBackend) {
    const apiChanges = toApiBookChanges(changes)
    let book = readBooks().find(item => item.id === id)

    if (!book) throw new Error('Livro não encontrado.')

    // Só manda o que mudou e o que a API guarda; concluir e reabrir têm rotas próprias
    if (Object.keys(apiChanges).length) {
      const { book: remote } = await apiFetch<{ book: ApiBook }>(`/books/${id}`, { method: 'PATCH', body: apiChanges })

      book = cacheBook(remote)
    }

    if ('coverPhoto' in changes) {
      book = { ...book, coverPhoto: changes.coverPhoto }
      saveBooks(readBooks().map(item => (item.id === id ? book! : item)))
    }

    return book
  }

  const books = readBooks()
  const current = books.find(book => book.id === id)

  if (!current) throw new Error('Livro não encontrado.')

  const book = { ...current, ...changes }

  saveBooks(books.map(item => (item.id === id ? book : item)))

  return book
}

export async function setActiveBook(id: string): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  if (hasBackend) {
    const { user: remote } = await apiFetch<{ user: ApiUser }>('/me', { method: 'PATCH', body: { activeBookId: id } })
    const next = adoptRemoteUser(remote)

    await syncAnswers(id).catch(() => {})

    return next
  }

  saveUser({ ...user, activeBookId: id })

  return withActiveBook({ ...user, activeBookId: id })
}

// Exclusão definitiva do livro: respostas, leitores, colaboradores e voz somem junto
export async function deleteBook(id: string): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const remote = hasBackend ? (await apiFetch<{ user: ApiUser }>(`/books/${id}`, { method: 'DELETE' })).user : null

  saveBooks(readBooks().filter(book => book.id !== id))
  PER_BOOK_KEYS.forEach(key => {
    try {
      window.localStorage.removeItem(bookKey(key, id))
    } catch {}
  })

  if (remote) return adoptRemoteUser(remote)

  const next = { ...user, activeBookId: user.activeBookId === id ? undefined : user.activeBookId }

  saveUser(next)

  return withActiveBook(next)
}

// Quantas perguntas cada livro já tem respondidas, para a lista de livros
export async function countAnsweredByBook(): Promise<Record<string, number>> {
  return Object.fromEntries(
    readBooks().map(book => {
      const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, book.id), {})

      return [book.id, questionsFor(book.role).filter(question => isAnswered(answers[question.id])).length]
    })
  )
}

// Um plano só, com tudo: a assinatura dá uma vaga de livro em andamento; cada vaga a mais custa o valor de extra.
// No anual, sai R$ 24,90 por mês, pagos de uma vez
export const subscription = { base: 29.9, extra: 9.9 }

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

// Vagas a mais: só tira uma vaga que está livre, nunca a de um livro em andamento
export async function setExtraSlots(extraSlots: number): Promise<User> {
  // Vaga extra é paga: com backend, só o pagamento muda isso (a API recusa vindo do app)
  if (hasBackend) {
    throw new Error('Vagas extras chegam junto com o pagamento. Por enquanto, conclua um livro para liberar a vaga.')
  }

  const { inProgress } = slotInfo()

  if (extraSlots < 0 || 1 + extraSlots < inProgress) {
    throw new Error('Conclua um livro em andamento antes de tirar essa vaga.')
  }

  return updateUser({ extraSlots })
}

// Concluir: o livro fica pronto, continua online para quem lê e libera a vaga
export async function concludeBook(id: string): Promise<UserBook> {
  if (hasBackend) {
    const { book, user } = await apiFetch<{ book: ApiBook; user: ApiUser }>(`/books/${id}/conclude`, { method: 'POST' })

    adoptRemoteUser(user)

    return cacheBook(book)
  }

  return updateBook(id, { status: 'concluido', concludedAt: new Date().toISOString() })
}

// Reabrir para mudar algo: volta a ocupar uma vaga
export async function reopenBook(id: string): Promise<UserBook> {
  if (hasBackend) {
    const { book, user } = await apiFetch<{ book: ApiBook; user: ApiUser }>(`/books/${id}/reopen`, { method: 'POST' })

    adoptRemoteUser(user)

    return cacheBook(book)
  }

  if (!(await hasFreeSlot())) {
    throw new Error('Todas as vagas estão em uso. Conclua outro livro ou adicione uma vaga.')
  }

  return updateBook(id, { status: 'em-andamento', concludedAt: undefined })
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

  if (hasBackend && bookId) {
    writePending(bookId, [questionId])
    await pushAnswer(bookId, questionId)

    // A conexão está de pé: aproveita para enviar o que tinha ficado pendente, sem segurar a tela
    if (readPending(bookId).size) void flushPendingAnswers(bookId)
  }

  return answer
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

// Traz as respostas do livro da API para o aparelho. O texto vem do servidor; fotos e áudio ainda
// moram só no aparelho. Respostas com alteração pendente aqui não são sobrescritas
async function syncAnswers(bookId: string) {
  const { answers: remote } = await apiFetch<{ answers: ApiAnswer[]; answeredCount: number }>(
    `/books/${bookId}/answers`
  )
  const local = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, bookId), {})
  const pending = readPending(bookId)
  const merged: Record<number, Answer> = { ...local }
  const remoteIds = new Set(remote.map(answer => answer.questionId))

  remote.forEach(answer => {
    if (pending.has(answer.questionId)) return

    const mine = local[answer.questionId]

    merged[answer.questionId] = {
      questionId: answer.questionId,
      text: answer.text,
      photos: mine?.photos ?? [],
      photoCaptions: mine?.photoCaptions,
      audio: mine?.audio,
      updatedAt: answer.updatedAt
    }
  })

  // Respondidas aqui que a API não conhece (gravadas sem conexão ou antes do backend): sobem agora
  const unsent = Object.values(local)
    .filter(answer => isAnswered(answer) && !remoteIds.has(answer.questionId))
    .map(answer => answer.questionId)

  write(bookKey(ANSWERS_KEY, bookId), merged)
  if (unsent.length) writePending(bookId, unsent)

  await flushPendingAnswers(bookId)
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
  const chapters = await getChapters(user)
  const answers = read<Record<number, Answer>>(bookKey(ANSWERS_KEY, id), {})
  const collaborators = read<Collaborator[]>(bookKey(COLLABORATORS_KEY, id), [])
  const contributions = read<Contribution[]>(bookKey(CONTRIBUTIONS_KEY, id), [])
  const nameOf = (id: string) => collaborators.find(collaborator => collaborator.id === id)?.name ?? 'Convidado'

  const approvedNames = contributions
    .filter(item => item.approved && item.text.trim())
    .map(item => nameOf(item.collaboratorId))

  return {
    title: user.coverTitle?.trim() || DEFAULT_COVER_TITLE,
    author: user.bookName?.trim() || user.name,
    dedication: user.dedication?.trim() || undefined,
    coverColor: user.coverColor ?? 'verde',
    coverPhoto: user.coverPhoto,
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
              .map(item => ({ name: nameOf(item.collaboratorId), text: item.text }))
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
  questionId,
  message
}: {
  name: string
  email: string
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
        questionIds: [...new Set([...existing.questionIds, questionId])]
      }
    : {
        id: crypto.randomUUID(),
        name: name.trim(),
        email: normalized,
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
  const contribution: Contribution = {
    id: current?.id ?? crypto.randomUUID(),
    collaboratorId: collaborator.id,
    questionId,
    text,
    approved: current?.text === text ? current.approved : false,
    updatedAt: new Date().toISOString()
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
  const books = readBooks().map(book => {
    const copy: BackupBook = { ...book }

    BACKUP_FIELDS.forEach(([key, field]) => {
      const value = read<unknown>(bookKey(key, book.id), null)

      if (value !== null) Object.assign(copy, { [field]: value })
    })

    return copy
  })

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
export async function restoreBackup(backup: Backup, mode: 'juntar' | 'substituir'): Promise<User> {
  const user = rawUser()

  if (!user) throw new Error('Sessão expirada. Entre de novo.')

  const snapshot: Record<string, string> = {}

  Object.keys(window.localStorage)
    .filter(key => key.startsWith('lvh:'))
    .forEach(key => {
      snapshot[key] = window.localStorage.getItem(key) ?? ''
    })

  const rollback = () => {
    Object.keys(window.localStorage)
      .filter(key => key.startsWith('lvh:'))
      .forEach(key => window.localStorage.removeItem(key))
    Object.entries(snapshot).forEach(([key, value]) => {
      try {
        window.localStorage.setItem(key, value)
      } catch {}
    })
  }

  const current = readBooks()

  if (mode === 'substituir') {
    current.forEach(book => PER_BOOK_KEYS.forEach(key => window.localStorage.removeItem(bookKey(key, book.id))))
  }

  const existingIds = new Set(mode === 'juntar' ? current.map(book => book.id) : [])
  const restored: UserBook[] = []
  let ok = true

  for (const { answers, bookmarks, collaborators, contributions, readers, audioLinks, printInterest, ...book } of backup.books) {
    const id = existingIds.has(book.id) ? crypto.randomUUID() : book.id
    const parts = { answers, bookmarks, collaborators, contributions, readers, audioLinks, printInterest }

    restored.push({ ...book, id })
    BACKUP_FIELDS.forEach(([key, field]) => {
      const value = parts[field]

      if (ok && value !== undefined && value !== null) ok = write(bookKey(key, id), value)
    })
  }

  const books = mode === 'juntar' ? [...current, ...restored] : restored
  const backupActive = restored[backup.books.findIndex(book => book.id === backup.user?.activeBookId)]?.id
  const activeId =
    mode === 'substituir'
      ? (backupActive ?? restored[0]?.id)
      : (books.find(book => book.id === user.activeBookId)?.id ?? restored[0]?.id)

  // Da conta da cópia vêm as preferências; e-mail e forma de entrar continuam os de quem está aqui agora
  const nextUser: User =
    mode === 'substituir' && backup.user
      ? { ...stripBookFields(backup.user), email: user.email, providers: user.providers, activeBookId: activeId }
      : { ...user, activeBookId: activeId }

  if (ok) ok = write(BOOKS_KEY, books)
  if (ok) ok = saveUser(nextUser)

  if (!ok) {
    rollback()
    throw new Error(
      'A cópia não coube no espaço do navegador, então nada foi alterado. Vozes e fotos são o que mais ocupa espaço.'
    )
  }

  return withActiveBook(nextUser)
}

// Exclusão definitiva: conta, respostas, convites e links somem juntos
export async function deleteAccount() {
  // Apaga a conta e encerra todas as sessões no servidor antes de limpar o navegador
  if (hasBackend) await apiFetch('/me', { method: 'DELETE' })

  try {
    Object.keys(window.localStorage)
      .filter(key => key.startsWith('lvh:'))
      .forEach(key => window.localStorage.removeItem(key))
  } catch {}
}
