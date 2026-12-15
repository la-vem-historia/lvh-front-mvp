import type { Metadata } from 'next'

import Ajuda from '@/components/ajuda/ajuda'
import { PaginaPerguntas } from '@/components/perguntas/pagina'

import { JsonLd, SITE } from '@/lib/seo'

export const metadata: Metadata = {
  title: 'Ajuda | Lá Vem História',
  description:
    'Dúvidas sobre o Lá Vem História: como entrar, escrever, gravar, convidar a família, ler e baixar o livro, assinar e cancelar. E um formulário para falar com a equipe.',
  alternates: { canonical: '/ajuda' },
  openGraph: { title: 'Ajuda', url: '/ajuda' }
}

// Central de ajuda: abre numa aba nova pelo menu do app (item Ajuda) e também vale para quem não tem conta.
// Usa a moldura das páginas públicas, com o cabeçalho e o rodapé da landing
export default function AjudaPage() {
  // Só a trilha em dados estruturados: o FAQPage já está na landing, e repetir as perguntas aqui as duplicaria
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Início', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Ajuda', item: `${SITE}/ajuda` }
    ]
  }

  return (
    <PaginaPerguntas>
      <JsonLd data={jsonLd} />
      <Ajuda />
    </PaginaPerguntas>
  )
}
