import { useEffect } from 'react'
import { motion } from 'motion/react'
import type { Categoria } from '../../../main/core/types'
import { IconeCategoria } from '../components/IconeCategoria'

const DURACAO = 0.8

export interface Ponto {
  x: number
  y: number
}

interface Props {
  nome: string
  categoria: Categoria
  de: Ponto
  para: Ponto
  aoChegar: () => void
}

// Um arquivo (ícone + nome) que voa de um ponto a outro do palco e some ao chegar.
// x e y usam molas diferentes: o descompasso entre elas desenha uma curva natural.
export function ArquivoVoando({ nome, categoria, de, para, aoChegar }: Props): React.JSX.Element {
  // Pousa quando some de vista, sem esperar a mola assentar no último décimo de pixel.
  useEffect(() => {
    const t = window.setTimeout(aoChegar, DURACAO * 1000)
    return () => window.clearTimeout(t)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <motion.div
      className="arquivo-voando"
      aria-hidden="true"
      initial={{ x: de.x, y: de.y, scale: 0.5, opacity: 0 }}
      animate={{ x: para.x, y: para.y, scale: [0.5, 1.08, 0.55], opacity: [0, 1, 1, 0] }}
      transition={{
        x: { type: 'spring', visualDuration: 0.75, bounce: 0, restDelta: 0.5 },
        y: { type: 'spring', visualDuration: 0.55, bounce: 0.12, restDelta: 0.5 },
        scale: { duration: DURACAO, times: [0, 0.3, 1], ease: 'easeOut' },
        opacity: { duration: DURACAO, times: [0, 0.12, 0.78, 1], ease: 'easeOut' }
      }}
    >
      <IconeCategoria categoria={categoria} tamanho={26} />
      <span className="arquivo-voando-nome">{nome}</span>
    </motion.div>
  )
}
