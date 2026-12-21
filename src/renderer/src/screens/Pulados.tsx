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

function Lista({ titulo, itens }: { titulo: string; itens: ItemPulado[] }): React.JSX.Element {
  return (
    <>
      <p>{titulo}</p>
      <ul>
        {itens.map((p, i) => (
          <li key={`${p.nome}-${i}`}>
            <strong>{p.nome}</strong>
            {p.ondeEsta && <span className="onde">Está em {p.ondeEsta}</span>}
            <span>{TEXTO[p.motivo]}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

// Aparece com calma, sem cor de alerta. No desfazer, um arquivo que não pôde voltar continua
// dentro da pasta organizada: a lista diz onde ele está.
export function Pulados({ itens }: { itens: ItemPulado[] }): React.JSX.Element | null {
  if (itens.length === 0) return null
  const naPastaOrganizada = itens.filter((p) => p.ondeEsta)
  const noLugar = itens.filter((p) => !p.ondeEsta)
  return (
    <motion.div className="pulados" variants={calmo} initial="inicial" animate="visivel">
      {naPastaOrganizada.length > 0 && (
        <Lista titulo="Estes arquivos continuam na pasta organizada:" itens={naPastaOrganizada} />
      )}
      {noLugar.length > 0 && (
        <Lista titulo="Estes arquivos ficaram onde estavam:" itens={noLugar} />
      )}
    </motion.div>
  )
}
