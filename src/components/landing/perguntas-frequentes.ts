// Perguntas frequentes da landing. A página de Ajuda (/ajuda) usa as mesmas, junto com as de uso do app
import { TRIAL_ANSWERS, TRIAL_DAYS } from '@/components/landing/teste-gratis'
import { EXTRA_SLOT_PRICE, PLAN_PRICES, formatBRL } from '@/lib/lvh/precos'

export type PerguntaFrequente = { question: string; answer: string }

export const CONTACT_EMAIL = 'ola@lavemhistoria.com.br'

// Perguntas na ordem em que costumam aparecer: primeiro o medo de escrever, depois onde ler e quem lê, livro e preço
export const questions: PerguntaFrequente[] = [
  {
    question: 'Preciso saber escrever bem?',
    answer:
      'Não. Cada pergunta puxa uma lembrança de cada vez, e você responde do seu jeito, como se estivesse contando para alguém. Se preferir falar, use o ditado: você fala e o texto aparece sozinho.'
  },
  {
    question: 'Como funcionam as perguntas?',
    answer:
      'São mais de 300 perguntas, na ordem de uma vida, em capítulos como De onde você vem, Sua infância, Seus amores, Seu trabalho e o que você ama e O que você quer me dizer. Você responde na ordem que quiser, pula as que não fazem sentido e marca as que quer deixar para depois.'
  },
  {
    question: 'Posso responder falando, em vez de escrever?',
    answer:
      'Pode. Você dita e o texto aparece sozinho na resposta. E ainda grava áudios curtos, de até 10 segundos, para o que a voz diz melhor do que a escrita: uma palavra difícil, uma cantiga, o jeito de chamar alguém. O áudio toca dentro do livro, para a família ouvir você.'
  },
  {
    question: 'Onde dá para ler o livro?',
    answer:
      'Em vários lugares. Direto no navegador do celular, do tablet ou do computador, virando as páginas como num livro. Você também baixa o livro em EPUB, o formato dos livros digitais, e lê no Kindle, no app Livros do iPhone, iPad e Mac, no Google Play Livros ou no Kobo. E ainda tem o PDF para imprimir.'
  },
  {
    question: 'Para quem posso mandar o livro?',
    answer:
      'Para quem você quiser, sem limite de leitores: filhos, netos, irmãos, amigos. O livro é fechado, então só lê quem você convidar, e você tira o acesso de qualquer pessoa quando quiser. Não precisa esperar terminar: a família já pode ler enquanto você escreve.'
  },
  {
    question: 'Como a pessoa convidada lê o livro?',
    answer:
      'Ela recebe um link pessoal, confirma o e-mail com um código e abre o livro no navegador, sem senha e sem instalar nada. Cada resposta nova aparece no livro dela sozinha, e as gravações tocam ali mesmo. Se preferir, você manda o EPUB para ela ler no Kindle ou no celular.'
  },
  {
    question: 'A família pode ajudar a contar?',
    answer:
      'Pode. Convide um irmão, um filho ou um amigo para responder uma pergunta também. A pessoa nunca vê a sua resposta, e a dela só entra no livro depois que você aprovar.'
  },
  {
    question: 'Dá para ter o livro impresso?',
    answer:
      'Dá. Você baixa um PDF no tamanho A5, com capa, sumário e capítulos, pronto para levar a uma gráfica. As respostas gravadas ganham um QR code: quem lê o livro impresso aponta o celular e ouve a sua voz. Também estamos testando com uma gráfica parceira um livro impresso e encadernado por nós. Ainda não tem data: ele só entra no site quando o papel, as cores e o acabamento estiverem à altura da história.'
  },
  {
    question: 'Quanto custa?',
    answer:
      `No anual, ${formatBRL(PLAN_PRICES.anualPorMes)} por mês: ${formatBRL(PLAN_PRICES.anual)} cobrados de uma vez, o mesmo que ganhar dois meses. No mensal, ${formatBRL(PLAN_PRICES.mensal)} por mês, sem fidelidade. A assinatura inclui um livro em andamento. Quando ele fica pronto, continua online para leitura, sem custo, e você pode começar o próximo. Para escrever mais de um ao mesmo tempo, cada livro a mais custa ${formatBRL(EXTRA_SLOT_PRICE)} por mês.`
  },
  {
    question: 'Como funciona o teste grátis?',
    answer: `Você cria a conta e usa tudo, com voz, fotos e família respondendo junto, por ${TRIAL_DAYS} dias ou até ${TRIAL_ANSWERS} respostas, o que vier primeiro. Depois, assina para continuar. Nada do que você escreveu no teste se perde.`
  },
  {
    question: 'Posso dar de presente?',
    answer:
      'Pode. Você compra um cartão-presente de 1, 3, 6 ou 12 meses, e quanto mais meses, menor o preço por mês. O cartão vai direto para o e-mail de quem ganha, ou chega para você em PDF, para imprimir e entregar em mãos. Quem ganha digita o código e usa tudo pelos meses do presente; a assinatura só é cobrada depois, se a pessoa quiser continuar.'
  },
  {
    question: 'Por que continuar assinando depois que o livro fica pronto?',
    answer:
      'Porque a vida continua depois da última página. Nasce um neto, alguém se casa, vem uma mudança de cidade, uma viagem, uma perda. Enquanto a assinatura estiver ativa, a gente lembra você de tempos em tempos e pergunta o que mudou desde a última vez, para contar enquanto ainda está fresco. Dá também para voltar às respostas antigas e acrescentar o que tinha ficado de fora, com fotos e gravações. Assim o livro fica vivo, sempre em dia com a sua história, e a família lê cada novidade no mesmo link. Se decidir parar, o livro pronto continua online para leitura, sem custo.'
  },
  {
    question: 'Posso cancelar?',
    answer:
      'Pode. No mensal não há fidelidade: você cancela e não é cobrado no mês seguinte. No anual, o valor dos 12 meses é cobrado de uma vez.'
  },
  {
    question: 'O que acontece se eu cancelar minha assinatura?',
    answer:
      'O livro fica fechado para edição: não dá mais para escrever, corrigir respostas, trocar fotos, gravar ou mudar a capa. Mas as histórias continuam suas. Você pode entrar e baixar tudo o que escreveu. As respostas, fotos e gravações só são apagadas se você excluir a conta ou se ela ficar 5 anos sem assinatura e sem nenhum acesso, e avisamos por e-mail antes.'
  },
  {
    question: 'Funciona no celular?',
    answer: 'Funciona no navegador do celular, do tablet e do computador, sem instalar nada.'
  },
  {
    question: 'O que acontece com as minhas histórias?',
    answer:
      'Elas são suas. Você pode baixar tudo o que escreveu quando quiser e, se decidir excluir a conta, as respostas, fotos e gravações são apagadas.'
  }
]
