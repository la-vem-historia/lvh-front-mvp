import type { StaticImageData } from 'next/image'

import type { Book, BookEntry } from '@/lib/lvh/types'

import fotoAmigos from '@/assets/landing/fotos/amigos.webp'
import fotoIrmaos from '@/assets/landing/fotos/irmaos.webp'
import fotoTriciclo from '@/assets/landing/fotos/triciclo.webp'

// O livro de exemplo da landing: a Maria, a mesma da conta de exemplo das telas do "Como funciona".
// Pessoa e histórias inventadas. Serve para quem visita folhear um livro de verdade antes de começar o seu

// Fotos que a Maria colou no livro. As mesmas servem de opção para a foto da capa
export const FOTOS_EXEMPLO = {
  triciclo: { image: fotoTriciclo, label: 'Triciclo' },
  irmaos: { image: fotoIrmaos, label: 'Irmãos' },
  amigos: { image: fotoAmigos, label: 'Amigos' }
} satisfies Record<string, { image: StaticImageData; label: string }>

export type FotoExemplo = keyof typeof FOTOS_EXEMPLO

// Uma resposta já pronta; a data é fixa, porque o leitor usa ela para saber quando repaginar
const entry = (
  id: number,
  question: string,
  text: string,
  photos: { image: StaticImageData; caption: string }[] = [],
  contributions: BookEntry['contributions'] = []
): BookEntry => ({
  question: { id, text: question },
  answer: {
    questionId: id,
    text,
    photos: photos.map(photo => photo.image.src),
    photoCaptions: photos.map(photo => photo.caption),
    updatedAt: '2026-11-01T12:00:00.000Z'
  },
  contributions
})

export const LIVRO_EXEMPLO: Book = {
  title: 'A minha história',
  author: 'Maria',
  dedication: 'Para a Lia e o Pedro, que um dia vão querer saber como foi.',
  coverColor: 'verde',
  coverPhoto: fotoTriciclo.src,
  paper: { color: 'marfim', type: 'datilografia' },
  photoCorners: 'couro',
  year: 2026,
  contributors: ['Paulo'],
  chapters: [
    {
      id: 'de-onde-voce-vem',
      number: 1,
      title: 'De onde você vem',
      entries: [
        entry(
          9001,
          'Onde e quando você nasceu?',
          'Nasci em Bento Gonçalves, em março de 1958, numa madrugada de chuva. A parteira era a dona Ida, que morava duas casas acima, e dizem que ela chegou de guarda-chuva e tamanco, porque não deu tempo de calçar o sapato.\nFui a segunda filha. O Paulo, meu irmão, tinha três anos e passou a noite inteira sentado na escada esperando para ver o bebê.'
        ),
        entry(
          9002,
          'Como era a sua mãe no dia a dia?',
          'A mãe acordava antes de todo mundo. Quando a gente levantava, o fogão a lenha já estava aceso e o leite já tinha fervido. Ela costurava para fora, e a máquina de costura ficava na janela da sala, para pegar a luz da tarde.\nEra brava quando precisava, mas ria fácil. Cantava enquanto costurava, sempre as mesmas três músicas, e até hoje eu não consigo ouvir nenhuma delas sem pensar nela.'
        ),
        entry(
          9003,
          'O que você sabe sobre como seus pais se conheceram?',
          'Eles se conheceram numa festa de São Pedro, na capela do bairro. O pai foi buscar um copo de quentão para a irmã e voltou sem o quentão, porque ficou conversando com a moça da barraca. A moça era a minha mãe.\nCasaram um ano depois, e a tia nunca deixou ele esquecer o quentão que nunca chegou.'
        )
      ]
    },
    {
      id: 'sua-infancia',
      number: 2,
      title: 'Sua infância',
      entries: [
        entry(
          9004,
          'Como era a casa onde você passou a infância?',
          'A casa tinha um porão onde o vô guardava as pipas de vinho. No inverno a geada cobria o parreiral inteiro, e a gente saía correndo de manhã para quebrar o gelo das poças com a ponta da bota.\nNa cozinha tinha um fogão a lenha que nunca apagava. A nona deixava uma chaleira sempre quente em cima dele, e era ali que a família inteira se juntava depois da janta para contar histórias.'
        ),
        entry(
          9005,
          'Quais eram suas brincadeiras favoritas?',
          'Pular elástico, bolinha de gude e esconde-esconde no meio das pipas. Mas o melhor era o triciclo vermelho que o pai trouxe de Caxias. Eu e o meu irmão Paulo brigávamos todo santo dia para ver quem andava primeiro.',
          [{ image: fotoTriciclo, caption: 'Eu e o Paulo no triciclo vermelho, 1962' }],
          [
            {
              name: 'Paulo',
              text: 'Para constar: quem andava primeiro era sempre ela, porque chorava mais alto.'
            }
          ]
        ),
        entry(
          9006,
          'Quem cuidava de você quando seus pais trabalhavam?',
          'O Paulo. Ele tinha seis anos e se achava o homem da casa. Me carregava pelo quintal para todo lado, mesmo quando eu já era pesada demais para ele, e não deixava ninguém chegar perto.',
          [{ image: fotoIrmaos, caption: 'O Paulo me segurando no quintal da nona, 1959' }]
        ),
        entry(
          9007,
          'Qual cheiro te leva direto para a infância?',
          'Cheiro de pão de milho saindo do forno de barro, nas manhãs de sábado. E de uva pisada, na época da vindima, quando o porão inteiro ficava doce e a gente voltava para casa com o pé roxo.'
        )
      ]
    },
    {
      id: 'juventude',
      number: 3,
      title: 'Juventude',
      entries: [
        entry(
          9008,
          'Quem eram seus melhores amigos na juventude?',
          'A Cida e a Lurdes, da escola normal. A gente fazia tudo junto: estudava, ia ao cinema no domingo e passava horas na praça falando dos meninos. O Paulo e o amigo dele, o Toninho, eram os nossos seguranças nos bailes, e se achavam muito elegantes.',
          [{ image: fotoAmigos, caption: 'O Paulo e o Toninho antes do baile do clube, 1971' }]
        ),
        entry(
          9009,
          'Como você conheceu o amor da sua vida?',
          'Foi num baile de Carnaval, em 1976. Ele pisou no meu pé duas vezes na mesma música e, em vez de pedir desculpa, perguntou se eu queria tentar de novo. Eu disse que sim, só para ver se ele melhorava.\nNão melhorou nunca. Dançamos juntos por quarenta e cinco anos.'
        ),
        entry(
          9010,
          'Qual foi a escolha mais difícil que você já fez?',
          'Sair de Bento para estudar em Porto Alegre. Eu tinha dezenove anos e nunca tinha dormido uma noite longe da mãe. Ela me levou até a rodoviária, me deu um pacote de bolachas e não chorou na minha frente. Só depois eu soube que ela chorou a viagem de volta inteira.\nFoi a melhor coisa que eu fiz, e também a mais difícil.'
        ),
        entry(
          9011,
          'Que conselho você daria para a Lia com vinte anos?',
          'Que ela não tenha pressa. Que viaje, que erre, que mude de ideia quantas vezes precisar. E que nunca deixe de visitar a avó, porque a avó tem muita história ainda para contar.'
        )
      ]
    }
  ]
}
