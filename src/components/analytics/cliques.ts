import { medir } from '@/lib/medir'

// Cliques do site medidos num lugar só, sem mexer em cada botão: os links para criar conta, voltar ao app, comprar ou
// resgatar presente (cta_click) e as perguntas da seção de dúvidas (abrir_duvida)

const destinoDo = (href: string) => {
  if (href.startsWith('/entrar?modo=criar')) return 'criar_conta'
  // Quem já entrou volta ao app pelo menu da landing
  if (href === '/app') return 'app'
  if (href.startsWith('/presente/resgatar')) return 'resgatar'
  if (href === '/presente' || href.startsWith('/presente?')) return 'presente'

  return null
}

// Onde estava o botão: menu, rodapé, a seção da landing (planos, presente…) ou a página
const localDo = (elemento: Element) => {
  if (elemento.closest('header')) return 'menu'
  if (elemento.closest('footer')) return 'rodape'

  const secao = elemento.closest('section[id]')

  if (secao) return secao.id
  if (window.location.pathname === '/') return 'hero'

  return window.location.pathname.split('/')[1] || 'pagina'
}

const aoClicar = (event: MouseEvent) => {
  if (!(event.target instanceof Element)) return

  const link = event.target.closest('a[href]')
  const destino = link && destinoDo(link.getAttribute('href') ?? '')

  if (link && destino) medir('cta_click', { local: localDo(link), destino })

  // Na captura o botão ainda mostra o estado de antes do clique: "false" quer dizer que vai abrir
  const duvida = event.target.closest('#duvidas button[aria-expanded]')

  if (duvida?.getAttribute('aria-expanded') === 'false') {
    medir('abrir_duvida', { duvida: (duvida.textContent ?? '').trim().slice(0, 100) })
  }
}

export function ouvirCliques() {
  document.addEventListener('click', aoClicar, { capture: true })

  return () => document.removeEventListener('click', aoClicar, { capture: true })
}
