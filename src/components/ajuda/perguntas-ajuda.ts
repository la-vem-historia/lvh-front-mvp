// Perguntas da página de Ajuda, por assunto. As que já estão no FAQ da landing vêm de lá, pelo texto da
// pergunta, para a resposta nunca ficar diferente nos dois lugares. As outras são do uso do app
import { questions, type PerguntaFrequente } from '@/components/landing/perguntas-frequentes'

export type Assunto = { id: string; titulo: string; perguntas: PerguntaFrequente[] }

// Pergunta do FAQ da landing. Se o texto mudar lá, o build quebra aqui em vez de sumir da Ajuda em silêncio
const daLanding = (question: string): PerguntaFrequente => {
  const found = questions.find(item => item.question === question)

  if (!found) throw new Error(`Pergunta não encontrada no FAQ da landing: ${question}`)

  return found
}

export const assuntos: Assunto[] = [
  {
    id: 'comecar',
    titulo: 'Começar',
    perguntas: [
      {
        question: 'Como eu entro na minha conta?',
        answer:
          'Na tela de entrar, digite o seu e-mail e toque em continuar: chega um código de 6 números, que você digita ali mesmo. Não há senha para lembrar. Se preferir, entre com a sua conta do Google, da Apple ou do Facebook.'
      },
      {
        question: 'O código para entrar não chegou. E agora?',
        answer:
          'Confira se o e-mail foi digitado certo e olhe as pastas de spam, lixo eletrônico e promoções. Às vezes o e-mail leva um minuto. Se não aparecer, toque em Reenviar código, que fica liberado depois de 30 segundos.'
      },
      daLanding('Funciona no celular?'),
      daLanding('Preciso saber escrever bem?')
    ]
  },
  {
    id: 'escrever',
    titulo: 'Escrever, ditar e gravar',
    perguntas: [
      daLanding('Como funcionam as perguntas?'),
      daLanding('Posso responder falando, em vez de escrever?'),
      {
        question: 'Posso pôr fotos nas respostas?',
        answer:
          'Pode. Em cada pergunta você acrescenta fotos e escreve uma legenda para cada uma. Elas aparecem no livro junto da resposta.'
      },
      {
        question: 'Como recebo uma pergunta por semana?',
        answer:
          'Em Configurações, na parte Pergunta da semana, escolha o dia e o horário. A próxima pergunta do seu livro chega por e-mail, e é só responder quando der.'
      }
    ]
  },
  {
    id: 'familia',
    titulo: 'Família e leitores',
    perguntas: [
      daLanding('A família pode ajudar a contar?'),
      daLanding('Para quem posso mandar o livro?'),
      daLanding('Como a pessoa convidada lê o livro?'),
      {
        question: 'Como tiro o acesso de alguém?',
        answer:
          'Em Configurações. Na parte Leitores do livro, toque em Remover acesso ao lado da pessoa, e ela deixa de abrir o livro. Na parte Colaboradores, Tirar acesso faz a pessoa parar de responder às perguntas que você liberou.'
      }
    ]
  },
  {
    id: 'livro',
    titulo: 'O livro',
    perguntas: [
      daLanding('Onde dá para ler o livro?'),
      {
        question: 'Como mudo a capa, o título e a dedicatória?',
        answer:
          'Abra o Livro e toque em Personalizar. Ali você muda o título, o nome de quem escreve, a dedicatória, a foto da capa e o papel das páginas, vendo o livro mudar ao lado antes de salvar.'
      },
      daLanding('Dá para ter o livro impresso?'),
      {
        question: 'Posso escrever mais de um livro?',
        answer:
          'Pode. No menu do livro aberto, toque em Criar outro livro. A assinatura inclui um livro em andamento por vez, e cada livro a mais, escrito ao mesmo tempo, tem um custo mensal à parte. Quem tem mais de um livro troca de livro pelo mesmo menu.'
      }
    ]
  },
  {
    id: 'assinatura',
    titulo: 'Assinatura e pagamento',
    perguntas: [
      daLanding('Quanto custa?'),
      daLanding('Como funciona o teste grátis?'),
      {
        question: 'Como cancelo a assinatura?',
        answer:
          'No menu da sua foto, abra Assinatura e toque em Cancelar assinatura. Antes de confirmar, a tela mostra até quando tudo continua liberado. Depois dessa data, o livro fica fechado para edição, mas dá para ler, compartilhar e baixar. Você pode voltar a assinar quando quiser, e nada se perde.'
      },
      daLanding('O que acontece se eu cancelar minha assinatura?'),
      {
        question: 'Ganhei um cartão-presente. Como uso?',
        answer:
          'Ainda não tem conta? Abra lavemhistoria.com.br/presente/resgatar, digite o código do cartão (ele começa com LVH) e crie a conta: o presente vale assim que você entra. Já tem conta? Abra Assinatura no menu da sua foto e digite o código em Tem um código de presente. Um segundo cartão soma os meses ao fim do primeiro.'
      }
    ]
  },
  {
    id: 'conta',
    titulo: 'Conta e privacidade',
    perguntas: [
      daLanding('O que acontece com as minhas histórias?'),
      {
        question: 'Como excluo a minha conta?',
        answer:
          'Em Configurações, no fim da página, toque em Excluir conta. Antes, baixe uma cópia de segurança, na parte logo acima: depois de excluída, a conta não volta, e as respostas, fotos e gravações são apagadas.'
      }
    ]
  }
]
