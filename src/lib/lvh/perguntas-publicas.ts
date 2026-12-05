// Amostra pública do banco de perguntas, para as páginas /perguntas (feitas para quem busca no Google
// "perguntas para fazer à minha avó" e afins). Lê o `bank` de perguntas.ts, a mesma fonte do catálogo,
// então pergunta nova no banco aparece aqui sozinha no próximo build.

import type { Role } from './types'
import { bank, resolve } from './perguntas'

export type Pessoa = {
  slug: string
  role: Role
  // "à sua mãe", "ao seu pai": o complemento de "Perguntas para fazer…"
  para: string
  // "a sua mãe", "o seu pai": sujeito das frases
  quem: string
  // "da sua mãe", "do seu pai"
  de: string
  // "ela", "ele"
  ela: string
  // "dela", "dele"
  dela: string
  // "À sua mãe": rótulo curto dos cartões e dos links
  rotulo: string
}

export const PESSOAS: Pessoa[] = [
  { slug: 'para-sua-mae', role: 'Mãe', para: 'à sua mãe', quem: 'a sua mãe', de: 'da sua mãe', ela: 'ela', dela: 'dela', rotulo: 'À sua mãe' },
  { slug: 'para-seu-pai', role: 'Pai', para: 'ao seu pai', quem: 'o seu pai', de: 'do seu pai', ela: 'ele', dela: 'dele', rotulo: 'Ao seu pai' },
  { slug: 'para-sua-avo', role: 'Avó', para: 'à sua avó', quem: 'a sua avó', de: 'da sua avó', ela: 'ela', dela: 'dela', rotulo: 'À sua avó' },
  { slug: 'para-seu-avo', role: 'Avô', para: 'ao seu avô', quem: 'o seu avô', de: 'do seu avô', ela: 'ele', dela: 'dele', rotulo: 'Ao seu avô' }
]

export const pessoaPorSlug = (slug: string) => PESSOAS.find(pessoa => pessoa.slug === slug)

// Quantas perguntas de cada capítulo aparecem na página. O resto fica para quem usa o Lá Vem História
export const POR_CAPITULO = 8

export type CapituloPublico = {
  id: string
  titulo: string
  perguntas: string[]
  // Total do capítulo para esse papel, para dizer quantas ficaram de fora
  total: number
}

// Capítulos dos avós que dependem de quem é o neto (filho do filho ou da filha): na página pública
// não dá para saber, então o título fica neutro
const TITULO_NEUTRO: Record<string, string> = {
  criacao: 'Quando o meu pai ou a minha mãe era criança'
}

// Na página pública ninguém sabe o gênero do neto nem se há parceiro: ficam de fora as perguntas que
// dependem disso, e também as de tema difícil, que no app vêm com o aviso de que dá para pular
const MARCA_DE_QUEM_RECEBE = /\[[rc]:/

export function capitulosPara(role: Role): CapituloPublico[] {
  return bank
    .map(chapter => {
      const doPapel = chapter.questions.filter(question => !question.roles || question.roles.includes(role))
      const publicas = doPapel.filter(
        question =>
          !question.optional &&
          !question.needs &&
          !MARCA_DE_QUEM_RECEBE.test(question.textFor?.[role] ?? question.text)
      )
      const tituloOriginal = chapter.titleFor?.[role] ?? chapter.title

      return {
        id: chapter.id,
        titulo: MARCA_DE_QUEM_RECEBE.test(tituloOriginal)
          ? (TITULO_NEUTRO[chapter.id] ?? resolve(tituloOriginal, role, {}))
          : resolve(tituloOriginal, role, {}),
        perguntas: publicas
          .slice(0, POR_CAPITULO)
          .map(question => resolve(question.textFor?.[role] ?? question.text, role, {})),
        total: doPapel.length
      }
    })
    .filter(capitulo => capitulo.perguntas.length > 0)
}

// Total de perguntas do papel no banco inteiro (o número que o livro de verdade tem)
export const totalPara = (role: Role) => capitulosPara(role).reduce((soma, capitulo) => soma + capitulo.total, 0)

// Quantas aparecem na página
export const mostradasPara = (role: Role) =>
  capitulosPara(role).reduce((soma, capitulo) => soma + capitulo.perguntas.length, 0)
