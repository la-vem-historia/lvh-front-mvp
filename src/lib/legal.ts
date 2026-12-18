// Dados legais do site, usados no rodapé, nas páginas /termos e /privacidade e nos avisos de aceite.
// Vale no navegador e no servidor: o LEGAL_DRAFT chega aos dois pelo next.config

// Rascunho em revisão: mostra o aviso no topo das páginas legais e os marcadores [CONFIRMAR] e [ADVOGADO]
// em destaque. Desliga com LEGAL_DRAFT=false, quando o texto final for aprovado
export const LEGAL_DRAFT = process.env.LEGAL_DRAFT !== 'false'

// Controlador provisório até a empresa do projeto ser aberta
export const EMPRESA = {
  nome: 'AHS - Arthur Henrique Silva LTDA',
  cnpj: '39.148.194/0001-02',
  email: 'ola@lavemhistoria.com.br',
  // Endereço completo com CEP, que o Decreto 7.962/2013 pede para lojas online. Ainda a confirmar
  endereco: null as string | null
}
