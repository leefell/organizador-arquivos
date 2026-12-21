import { motion, useReducedMotion } from 'motion/react'
import { mola } from '../motion/variantes'

// Círculo que cresce com mola e um traço desenhado por dentro (pathLength 0 → 1).
// "certo" é o check de concluído; "volta" é a seta de quem devolveu tudo.
export function Selo({ desenho }: { desenho: 'certo' | 'volta' }): React.JSX.Element {
  // Com movimento reduzido o selo só aparece (fade), já com o traço completo.
  const reduzido = useReducedMotion() ?? false
  return (
    <motion.svg
      className={`selo ${desenho}`}
      viewBox="0 0 88 88"
      width="88"
      height="88"
      aria-hidden="true"
      initial={{ scale: 0.4, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', visualDuration: 0.5, bounce: 0.45 }}
    >
      <circle className="selo-fundo" cx="44" cy="44" r="40" />
      <motion.path
        className="selo-traco"
        d={
          desenho === 'certo'
            ? 'M27 45.5l11.5 11.5L62 33.5'
            : 'M58 50a16 16 0 1 1-4.7-19.3M56 22v10H46'
        }
        initial={reduzido ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ ...mola.traco, delay: 0.25 }}
      />
    </motion.svg>
  )
}
