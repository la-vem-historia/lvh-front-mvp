// Alvo de toque no celular (abaixo de 768px): a área que recebe o dedo cresce até 44×44, o mínimo que a Apple
// recomenda, sem mudar o desenho. Um ::after invisível, centrado no elemento e nunca menor que ele, pega o toque.
// O elemento ganha `relative` no celular: não use em quem já é absolute, fixed ou sticky
export const alvoDeToqueClassName =
  'max-md:relative max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-full max-md:after:min-h-11 max-md:after:min-w-11 max-md:after:-translate-1/2'
