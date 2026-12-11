// Antes de medir as páginas, o livro precisa das fontes de verdade. O document.fonts.ready só espera as
// fontes que a página já pediu: a letra das respostas (IM Fell) e as itálicas só são pedidas quando
// aparecem, e a paginação podia sair medida com a fonte reserva
const VARIAVEIS = ['--font-fraunces', '--font-fell', '--font-inter']

// Uma fonte lenta não pode segurar o livro para sempre: depois disso, segue com o que já chegou
const ESPERA_MAXIMA = 4000

const semAspas = (nome: string) => nome.trim().replace(/^['"]|['"]$/g, '')

export async function carregarFontesDoLivro() {
  const estilo = getComputedStyle(document.body)
  const familias = new Set(
    VARIAVEIS.flatMap(variavel => estilo.getPropertyValue(variavel).split(',').map(semAspas)).filter(Boolean)
  )
  const faces = [...document.fonts].filter(face => familias.has(semAspas(face.family)))

  // allSettled: uma fonte que falha (sem internet, por exemplo) não impede o livro de abrir
  await Promise.race([
    Promise.allSettled(faces.map(face => face.load())),
    new Promise(resolve => setTimeout(resolve, ESPERA_MAXIMA))
  ])
  await document.fonts.ready
}
