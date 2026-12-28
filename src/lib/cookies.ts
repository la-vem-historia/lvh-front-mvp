import { useSyncExternalStore } from 'react'

// Escolha da pessoa sobre os cookies de medição (Google Analytics), guardada no navegador.
// Sem escolha feita, o aviso aparece e o Analytics não carrega.

export type EscolhaCookies = 'aceito' | 'recusado'

const KEY = 'lvh:cookies'
// Avisa os componentes da mesma aba quando a escolha muda
const EVENTO = 'lvh:cookies'
// Pede para mostrar o aviso de novo, a quem já escolheu
const EVENTO_REABRIR = 'lvh:cookies:reabrir'

export function lerEscolha(): EscolhaCookies | null {
  try {
    const valor = window.localStorage.getItem(KEY)
    return valor === 'aceito' || valor === 'recusado' ? valor : null
  } catch {
    return null
  }
}

export function salvarEscolha(escolha: EscolhaCookies) {
  try {
    window.localStorage.setItem(KEY, escolha)
  } catch {
    // Sem espaço ou em modo privado: vale só para esta visita
  }
  window.dispatchEvent(new CustomEvent<EscolhaCookies>(EVENTO, { detail: escolha }))
}

// Mostra o aviso de novo. A escolha atual continua valendo até a pessoa escolher outra
export function reabrirAviso() {
  window.dispatchEvent(new Event(EVENTO_REABRIR))
}

export function ouvirReabrir(callback: () => void) {
  window.addEventListener(EVENTO_REABRIR, callback)
  return () => window.removeEventListener(EVENTO_REABRIR, callback)
}

export function ouvirEscolha(callback: (escolha: EscolhaCookies | null) => void) {
  const naAba = (e: Event) => callback((e as CustomEvent<EscolhaCookies>).detail)
  // Outra aba mudou a escolha
  const emOutraAba = (e: StorageEvent) => {
    if (e.key === KEY) callback(lerEscolha())
  }
  window.addEventListener(EVENTO, naAba)
  window.addEventListener('storage', emOutraAba)
  return () => {
    window.removeEventListener(EVENTO, naAba)
    window.removeEventListener('storage', emOutraAba)
  }
}

/**
 * A escolha atual, sempre em dia com o navegador. No servidor (e na primeira renderização)
 * devolve undefined: o aviso só decide se aparece depois de ler o localStorage.
 */
export function useEscolhaCookies(): EscolhaCookies | null | undefined {
  return useSyncExternalStore<EscolhaCookies | null | undefined>(
    (avisar) => ouvirEscolha(() => avisar()),
    lerEscolha,
    () => undefined
  )
}
