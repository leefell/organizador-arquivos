import { motion } from 'motion/react'
import { cascata, surgir } from '../motion/variantes'
export function Vazia({ aoVoltar }: { aoVoltar: () => void }): React.JSX.Element {
  return (
    <motion.section className="tela" variants={cascata(0.08, 0.1)}>
      <motion.h1 variants={surgir}>Esta pasta já está organizada. Nada para mover.</motion.h1>
      <motion.div className="acoes" variants={surgir}>
        <button type="button" className="botao principal" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </motion.div>
    </motion.section>
  )
}
