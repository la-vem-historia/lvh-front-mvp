// Tinta de gráfica para o texto do livro (classe book-ink). Impressa, a letra engorda um fio, porque a tinta se
// espalha nas fibras do papel, e perde o contorno recortado da tela. O filtro faz só isso: um desfoque bem curto e
// um novo corte no alfa, que devolve a nitidez com a letra um pouco mais cheia e a borda macia. Nada de granulado
// nem de desvio na borda: na tela, isso vira pixel solto.
// O filtro mora uma vez só na página, escondido, e o CSS aponta para ele. As medidas estão em px da página do
// livro, então o efeito escala junto quando o livro cresce ou diminui na tela
const TintaFiltro = () => (
  <svg aria-hidden='true' width='0' height='0' className='pointer-events-none absolute' focusable='false'>
    <filter id='lvh-tinta' x='-2%' y='-10%' width='104%' height='120%' colorInterpolationFilters='sRGB'>
      <feGaussianBlur in='SourceGraphic' stdDeviation='0.22' result='espalhada' />
      <feComponentTransfer in='espalhada'>
        <feFuncA type='linear' slope='1.06' intercept='0' />
      </feComponentTransfer>
    </filter>
  </svg>
)

export default TintaFiltro
