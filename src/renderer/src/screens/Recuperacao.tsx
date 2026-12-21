import { motion } from 'motion/react'
import { cascata, surgir } from '../motion/variantes'
import { contar } from '../texto'

interface Props {
  movidos: number
  aoDesfazer: () => void
  aoManter: () => void
}

export function Recuperacao({ movidos, aoDesfazer, aoManter }: Props): React.JSX.Element {
  return (
    <motion.section className="tela" variants={cascata(0.08, 0.1)}>
      <motion.h1 variants={surgir}>
        A última organização foi interrompida. {movidos}{' '}
        {contar(movidos, 'arquivo já tinha sido movido', 'arquivos já tinham sido movidos')}.
      </motion.h1>
      <motion.div className="acoes" variants={surgir}>
        <button type="button" className="botao principal" onClick={aoDesfazer}>
          Desfazer o que foi feito
        </button>
        <button type="button" className="botao" onClick={aoManter}>
          Manter assim
        </button>
      </motion.div>
    </motion.section>
  )
}
