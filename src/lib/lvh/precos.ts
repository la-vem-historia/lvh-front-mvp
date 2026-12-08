// Preços e regras do teste grátis, num lugar só: a landing, as dúvidas, o app, o presente e o checkout leem daqui.
// Mudou o preço ou a regra, muda aqui

// O teste: 14 dias ou 14 respostas, o que vier primeiro
export const TRIAL_DAYS = 14
export const TRIAL_ANSWERS = 14

// O mensal é mais caro de propósito, para o anual valer a pena: R$ 24,90 por mês, pagos de uma vez
export const PLAN_PRICES = {
  mensal: 29.9,
  anualPorMes: 24.9,
  anual: 298.8
} as const

// O que se economiza no anual frente a 12 meses do mensal: R$ 60, o mesmo que dois meses grátis
export const ANNUAL_SAVINGS = Math.round((PLAN_PRICES.mensal * 12 - PLAN_PRICES.anual) * 100) / 100

// A assinatura inclui um livro em andamento; cada livro a mais ao mesmo tempo é uma vaga, por mês
export const EXTRA_SLOT_PRICE = 9.9

// "R$ 29,90"
export const formatBRL = (value: number) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 })
