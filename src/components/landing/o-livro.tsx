import Link from 'next/link'

import { Button } from '@/components/ui/button'
import { MotionPreset } from '@/components/ui/motion-preset'
import { DrawLine, WordsReveal } from '@/components/landing/motion'
import Cta from '@/components/landing/cta'
import LivroFotos from '@/components/landing/livro-fotos'

const reveal = {
  fade: true,
  slide: { direction: 'down' as const, offset: 24 },
  transition: { duration: 0.6, ease: 'easeOut' as const }
}

const details = [
  {
    title: 'Fechado, só para convidados',
    text: 'Você escolhe quem pode ler, pessoa por pessoa, e tira o acesso de qualquer uma quando quiser.'
  },
  {
    title: 'A sua voz dentro das páginas',
    text: 'Os áudios que você gravou tocam ali mesmo, e a família ouve a sua voz junto da história.'
  },
  {
    title: 'Fotos ao lado das histórias',
    text: 'As fotos que você acrescentou aparecem junto às lembranças que elas contam.'
  }
]

const OLivro = () => {
  return (
    <section id='o-livro' className='bg-paper scroll-mt-24'>
      <div className='mx-auto grid max-w-7xl gap-16 px-4 py-24 max-md:gap-10 max-md:py-12 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-16 lg:py-32'>
        {/* O livro de verdade, num card como o hero: as capas em cada cor, o livro aberto e o modo noite, se alternando */}
        <MotionPreset {...reveal} className='flex items-center lg:col-span-6'>
          <LivroFotos className='bg-cream aspect-square w-full rounded-2xl max-md:aspect-[4/3]' />
        </MotionPreset>

        <div className='flex flex-col gap-12 max-md:gap-8 max-md:text-center lg:col-span-5 lg:col-start-8 lg:justify-center'>
          <MotionPreset {...reveal} delay={0.1} className='flex flex-col gap-4'>
            <p className='text-sm font-medium uppercase'>O livro</p>
            <WordsReveal
              as='h2'
              text='Um livro de verdade, para ler em qualquer tela.'
              className='font-heading text-display max-md:text-[1.625rem] max-md:leading-[1.25]'
            />
            <p className='text-muted-foreground text-base text-pretty'>
              Nada de arquivo esquecido no computador. O que você conta vira um livro digital, com capa, sumário e
              capítulos, que cresce a cada resposta.
            </p>
          </MotionPreset>

          <dl className='flex flex-col'>
            {details.map((detail, index) => (
              <MotionPreset
                key={detail.title}
                {...reveal}
                delay={0.1 * (index + 2)}
                className='relative flex flex-col gap-4 py-8 max-md:gap-3 max-md:py-6'
              >
                <DrawLine className='bg-foreground absolute inset-x-0 top-0' delay={0.12 * index} />
                <dt className='text-sm font-bold uppercase'>{detail.title}</dt>
                <dd className='text-muted-foreground text-base leading-relaxed'>{detail.text}</dd>
              </MotionPreset>
            ))}
          </dl>

          {/* Antes de começar, dá para folhear o livro de exemplo da Maria no mesmo modo de leitura da família */}
          <MotionPreset {...reveal} delay={0.5} className='flex flex-wrap gap-3 max-md:justify-center'>
            <Cta>Começar o meu livro</Cta>
            <Button
              render={<Link href='/livro-de-exemplo' />}
              nativeButton={false}
              variant='outline'
              size='cta'
              className='w-full sm:w-fit'
            >
              Folhear um livro de exemplo
            </Button>
          </MotionPreset>
        </div>
      </div>
    </section>
  )
}

export default OLivro
