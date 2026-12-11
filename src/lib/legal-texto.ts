import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { LEGAL_DRAFT } from '@/lib/legal'

// Lê docs/legal/politica-termos.md no build e separa as duas partes em seções, parágrafos e listas.
// O formato é o markdown exportado do documento: "# Parte", "## Seção", "- item", **negrito** e *itálico*

export type Bloco = { tipo: 'paragrafo'; texto: string } | { tipo: 'lista'; itens: string[] }
export type Secao = { id: string; titulo: string; blocos: Bloco[] }
export type TextoLegal = { atualizadoEm: string | null; secoes: Secao[] }

const PARTES = { termos: '# Parte A. Termos de Uso', privacidade: '# Parte B. Política de Privacidade' }

// Marcadores de pendência: [CONFIRMAR], [ADVOGADO] e as variações com dois-pontos
export const MARCADOR = /\[(?:CONFIRMAR|ADVOGADO)[^\]]*\]/g

// Fora do rascunho, os marcadores somem do texto publicado
const limpar = (texto: string) =>
  (LEGAL_DRAFT ? texto : texto.replace(/\s*\[(?:CONFIRMAR|ADVOGADO)[^\]]*\]/g, '')).trim()

const slug = (titulo: string) =>
  titulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const lerTextoLegal = (parte: keyof typeof PARTES): TextoLegal => {
  const arquivo = readFileSync(join(process.cwd(), 'docs/legal/politica-termos.md'), 'utf8')
  const inicio = arquivo.indexOf(PARTES[parte])
  const fim = parte === 'termos' ? arquivo.indexOf(PARTES.privacidade) : arquivo.length

  if (inicio < 0) throw new Error(`Parte não encontrada em docs/legal/politica-termos.md: ${PARTES[parte]}`)

  const linhas = arquivo.slice(inicio, fim).split('\n').slice(1)
  const secoes: Secao[] = []
  let atualizadoEm: string | null = null
  let paragrafo: string[] = []

  const fecharParagrafo = () => {
    const texto = limpar(paragrafo.join(' '))

    if (texto && secoes.length) secoes.at(-1)!.blocos.push({ tipo: 'paragrafo', texto })
    paragrafo = []
  }

  for (const linha of linhas.map(linha => linha.trim())) {
    const data = linha.match(/^\*Última atualização: (.*)\*$/)

    if (data) {
      atualizadoEm = limpar(data[1]) || null
    } else if (linha.startsWith('## ')) {
      fecharParagrafo()
      const titulo = linha.slice(3).trim()

      secoes.push({ id: slug(titulo), titulo, blocos: [] })
    } else if (linha.startsWith('- ')) {
      fecharParagrafo()
      const blocos = secoes.at(-1)?.blocos
      const ultimo = blocos?.at(-1)
      const item = limpar(linha.slice(2))

      if (ultimo?.tipo === 'lista') ultimo.itens.push(item)
      else blocos?.push({ tipo: 'lista', itens: [item] })
    } else if (linha) {
      paragrafo.push(linha)
    } else {
      fecharParagrafo()
    }
  }

  fecharParagrafo()

  return { atualizadoEm, secoes }
}
