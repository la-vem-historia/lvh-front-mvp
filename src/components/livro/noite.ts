// Modo noite: as luzes do quarto apagadas e uma luz de leitura acesa um pouco acima de quem lê (acima da câmera).
// Por isso o centro da luz fica um pouco acima do meio do livro, e tudo o que ela alcança se ilumina junto:
// - a superfície: o mesmo creme do site, só que na penumbra, com uma poça de luz quente embaixo e em volta do
//   livro que vai se apagando até o escuro nas bordas da tela
// - o livro: claro no meio e escurecendo aos poucos para as pontas e as bordas (a vinheta de uma luz só)
// A sombra do livro cai para baixo e um pouco para a frente, porque a luz vem de cima e da frente
const LIGHT_AT = '50% 40%'
export const NIGHT_ROOM = '#120f0c'
export const NIGHT_SURFACE = `radial-gradient(ellipse 70% 78% at ${LIGHT_AT}, rgb(156 142 118) 0%, rgb(118 105 86) 32%, rgb(66 57 46) 62%, rgb(30 25 20) 85%, rgb(18 15 12) 100%)`
// Vinheta da luz, em multiplicação sobre tudo: branca no centro, caindo para as pontas do livro e para fora
export const NIGHT_LAMP = `radial-gradient(ellipse 60% 70% at ${LIGHT_AT}, rgb(255 252 246) 0%, rgb(252 245 232) 40%, rgb(236 222 200) 62%, rgb(200 182 158) 80%, rgb(140 122 100) 100%)`
export const NIGHT_SHADOW = 'drop-shadow(0 8px 10px rgb(0 0 0 / 0.5)) drop-shadow(0 26px 40px rgb(0 0 0 / 0.42))'
// Quanto tempo as luzes levam para apagar e acender
export const LIGHTS_MS = 900
