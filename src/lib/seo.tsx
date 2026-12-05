// Endereço oficial do site, usado no sitemap, no robots.txt e nos dados estruturados
export const SITE = 'https://www.lavemhistoria.com.br'

// Dados estruturados (JSON-LD). O "<" vira < para nenhum texto fechar o <script> antes da hora
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type='application/ld+json'
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  )
}
