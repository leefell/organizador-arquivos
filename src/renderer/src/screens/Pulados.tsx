import { motion } from 'motion/react'
import type { ItemPulado, MotivoPulo } from '../../../main/core/types'
import { calmo } from '../motion/variantes'

const TEXTO: Record<MotivoPulo, string> = {
  'em-uso': 'Estava aberto em outro programa',
  'sem-permissao': 'O Windows não deixou mexer',
  'nao-encontrado': 'Não estava mais lá',
  'destino-ocupado': 'Já havia outro arquivo com esse nome no lugar',
  erro: 'Algo deu errado com este arquivo'
}

// Aparece com calma, sem cor de alerta: são arquivos que só ficaram onde estavam.
export function Pulados({ itens }: { itens: ItemPulado[] }): React.JSX.Element | null {
  if (itens.length === 0) return null
  return (
    <motion.div className="pulados" variants={calmo} initial="inicial" animate="visivel">
      <p>Estes arquivos ficaram onde estavam:</p>
      <ul>
        {itens.map((p, i) => (
          <li key={`${p.nome}-${i}`}>
            <strong>{p.nome}</strong>
            <span>{TEXTO[p.motivo]}</span>
          </li>
        ))}
      </ul>
    </motion.div>
  )
}
