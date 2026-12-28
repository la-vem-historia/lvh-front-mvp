'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Script from 'next/script'

import { ouvirCliques } from '@/components/analytics/cliques'

import { useEscolhaCookies } from '@/lib/cookies'

// ID de medição do GA4 (é público, vai no HTML de qualquer jeito)
const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? 'G-MVZYQ2X7NQ'

// Só mede no domínio de produção: previews da Vercel e localhost ficam de fora
const emProducao = () => {
  const host = window.location.hostname
  return host === 'lavemhistoria.com.br' || host.endsWith('.lavemhistoria.com.br')
}
const semAssinatura = () => () => {}

// Os links de leitura, voz e colaboração levam o token de acesso no caminho, e o cartão-presente leva
// o código que resgata o presente: nenhum dos dois pode ir para o Google
const ROTAS_COM_TOKEN = ['/ler/', '/ouvir/', '/colaborar/', '/checkout/', '/presente/cartao/']

function caminhoSeguro(pathname: string) {
  const rota = ROTAS_COM_TOKEN.find((r) => pathname.startsWith(r))
  return rota ? `${rota}[token]` : pathname
}

// Parâmetros que dizem ao GA4 de onde a visita veio (Instagram, e-mail, anúncio). Só eles ficam no endereço:
// o resto da query string pode levar dados da pessoa e nunca vai para o Google
const PARAMETROS_DE_CAMPANHA = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id', 'gclid']

function campanha(search: string) {
  const origem = new URLSearchParams(search)
  const mantidos = new URLSearchParams()
  for (const parametro of PARAMETROS_DE_CAMPANHA) {
    const valor = origem.get(parametro)
    if (valor) mantidos.set(parametro, valor.slice(0, 100))
  }
  const texto = mantidos.toString()
  return texto ? `?${texto}` : ''
}

// _ga e _ga_<ID>, gravados pelo Google no domínio principal
function apagarCookiesDoAnalytics() {
  const dominio = window.location.hostname.replace(/^www\./, '')
  for (const nome of ['_ga', `_ga_${GA_ID.replace(/^G-/, '')}`]) {
    document.cookie = `${nome}=; Max-Age=0; path=/`
    document.cookie = `${nome}=; Max-Age=0; path=/; domain=.${dominio}`
  }
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/**
 * Google Analytics 4, carregado só depois que a pessoa aceita os cookies.
 * As visualizações de página são enviadas à mão, a cada troca de rota, com os tokens trocados por "[token]"
 * e, da query string, só os parâmetros de campanha.
 */
export default function GoogleAnalytics() {
  const pathname = usePathname()
  const escolha = useEscolhaCookies()
  const ativo = useSyncExternalStore(semAssinatura, emProducao, () => false)
  const ultimoEnvio = useRef<string | null>(null)

  const medir = ativo && escolha === 'aceito'

  // Mudou de ideia: recusar desliga o Analytics nesta visita (sem isso ele ainda mandaria sinais sem cookie) e
  // apaga os cookies que ele deixou. Vem antes dos outros efeitos para a visita só ser enviada já com a escolha nova
  useEffect(() => {
    if (!ativo || !escolha) return
    const aceito = escolha === 'aceito'
    ;(window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = !aceito
    window.gtag?.('consent', 'update', { analytics_storage: aceito ? 'granted' : 'denied' })
    if (!aceito) apagarCookiesDoAnalytics()
  }, [ativo, escolha])

  useEffect(() => {
    if (!medir || !window.gtag) return
    const caminho = caminhoSeguro(pathname)
    if (ultimoEnvio.current === caminho) return
    const anterior = ultimoEnvio.current
    ultimoEnvio.current = caminho
    // "set" vale para todos os eventos seguintes, inclusive rolagem e cliques automáticos:
    // sem isso eles levariam o endereço completo, com token e query string
    window.gtag('set', {
      page_location: window.location.origin + caminho + campanha(window.location.search),
      page_path: caminho,
      page_title: document.title,
      ...(anterior ? { page_referrer: window.location.origin + anterior } : {})
    })
    window.gtag('event', 'page_view')
  }, [medir, pathname])

  // Cliques nos botões de criar conta e de presente, e nas perguntas das dúvidas
  useEffect(() => (medir ? ouvirCliques() : undefined), [medir])

  if (!medir) return null

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy='afterInteractive' />
      <Script
        id='ga4'
        strategy='afterInteractive'
        dangerouslySetInnerHTML={{
          __html: `
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            window.gtag = gtag;
            gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
            gtag('js', new Date());
            var rotas = ${JSON.stringify(ROTAS_COM_TOKEN)};
            function seguro(caminho) {
              var r = rotas.find(function (x) { return caminho.indexOf(x) === 0; });
              return r ? r + '[token]' : caminho;
            }
            var campos = ${JSON.stringify(PARAMETROS_DE_CAMPANHA)};
            function campanha(busca) {
              var origem = new URLSearchParams(busca), mantidos = new URLSearchParams();
              campos.forEach(function (p) { var v = origem.get(p); if (v) mantidos.set(p, v.slice(0, 100)); });
              var t = mantidos.toString();
              return t ? '?' + t : '';
            }
            // Visitas da equipe: abrir o site uma vez com ?equipe=1 marca este navegador, e o GA4 filtra o
            // traffic_type "internal". ?equipe=0 desmarca
            try {
              var equipe = new URLSearchParams(location.search).get('equipe');
              if (equipe === '1') localStorage.setItem('lvh:equipe', '1');
              if (equipe === '0') localStorage.removeItem('lvh:equipe');
              if (localStorage.getItem('lvh:equipe')) gtag('set', { traffic_type: 'internal' });
            } catch (e) {}
            var c = seguro(location.pathname);
            var ref = '';
            try {
              var u = new URL(document.referrer);
              ref = u.origin === location.origin ? u.origin + seguro(u.pathname) : u.origin;
            } catch (e) {}
            gtag('set', { page_location: location.origin + c + campanha(location.search), page_path: c, page_title: document.title, page_referrer: ref });
            gtag('config', '${GA_ID}', { send_page_view: false, allow_google_signals: false });
            gtag('event', 'page_view');
          `
        }}
        onReady={() => {
          // A primeira página já foi enviada pelo script acima
          ultimoEnvio.current = caminhoSeguro(window.location.pathname)
        }}
      />
    </>
  )
}
