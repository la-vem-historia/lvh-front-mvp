'use client'

import { useEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import Script from 'next/script'

import { useEscolhaCookies } from '@/lib/cookies'

// ID de medição do GA4 (é público, vai no HTML de qualquer jeito)
const GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? 'G-MVZYQ2X7NQ'

// Só mede no domínio de produção: previews da Vercel e localhost ficam de fora
const emProducao = () => {
  const host = window.location.hostname
  return host === 'lavemhistoria.com.br' || host.endsWith('.lavemhistoria.com.br')
}
const semAssinatura = () => () => {}

// Os links de leitura, voz e colaboração levam o token de acesso no caminho:
// o token nunca pode ir para o Google
const ROTAS_COM_TOKEN = ['/ler/', '/ouvir/', '/colaborar/', '/checkout/']

function caminhoSeguro(pathname: string) {
  const rota = ROTAS_COM_TOKEN.find((r) => pathname.startsWith(r))
  return rota ? `${rota}[token]` : pathname
}

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/**
 * Google Analytics 4, carregado só depois que a pessoa aceita os cookies.
 * As visualizações de página são enviadas à mão, a cada troca de rota, sem a query string
 * e com os tokens trocados por "[token]".
 */
export default function GoogleAnalytics() {
  const pathname = usePathname()
  const escolha = useEscolhaCookies()
  const ativo = useSyncExternalStore(semAssinatura, emProducao, () => false)
  const ultimoEnvio = useRef<string | null>(null)

  const medir = ativo && escolha === 'aceito'

  useEffect(() => {
    if (!medir || !window.gtag) return
    const caminho = caminhoSeguro(pathname)
    if (ultimoEnvio.current === caminho) return
    const anterior = ultimoEnvio.current
    ultimoEnvio.current = caminho
    // "set" vale para todos os eventos seguintes, inclusive rolagem e cliques automáticos:
    // sem isso eles levariam o endereço completo, com token e query string
    window.gtag('set', {
      page_location: window.location.origin + caminho,
      page_path: caminho,
      page_title: document.title,
      ...(anterior ? { page_referrer: window.location.origin + anterior } : {})
    })
    window.gtag('event', 'page_view')
  }, [medir, pathname])

  // Mudou de ideia com o Analytics já carregado nesta visita: só atualiza o consentimento
  useEffect(() => {
    if (!ativo || !escolha || !window.gtag) return
    window.gtag('consent', 'update', { analytics_storage: escolha === 'aceito' ? 'granted' : 'denied' })
  }, [ativo, escolha])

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
            var c = seguro(location.pathname);
            var ref = '';
            try {
              var u = new URL(document.referrer);
              ref = u.origin === location.origin ? u.origin + seguro(u.pathname) : u.origin;
            } catch (e) {}
            gtag('set', { page_location: location.origin + c, page_path: c, page_title: document.title, page_referrer: ref });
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
