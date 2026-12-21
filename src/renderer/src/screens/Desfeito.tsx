import { motion } from 'motion/react'
import type { Relatorio } from '../../../main/core/types'
import { Selo } from '../components/Selo'
import { cascata, mola, surgir } from '../motion/variantes'
import { contar } from '../texto'
import { Pulados } from './Pulados'

interface Props {
  relatorio: Relatorio
  podeDesfazer: boolean
  aoDesfazer: () => void
  aoVoltar: () => void
}

export function Desfeito({
  relatorio,
  podeDesfazer,
  aoDesfazer,
  aoVoltar
}: Props): React.JSX.Element {
  return (
    <motion.section className="tela concluido" variants={cascata(0.07, 0.35)}>
      <Selo desenho="volta" />
      <motion.h1 variants={surgir}>
        Tudo certo! {relatorio.movidos}{' '}
        {contar(relatorio.movidos, 'arquivo voltou para o lugar', 'arquivos voltaram para o lugar')}
        .
      </motion.h1>
      <Pulados itens={relatorio.pulados} />
      {podeDesfazer && (
        <motion.p variants={surgir}>
          Alguns arquivos não puderam voltar agora. Feche os programas que estão usando eles e tente
          de novo.
        </motion.p>
      )}
      <motion.div className="acoes" variants={surgir}>
        {podeDesfazer && (
          <button type="button" className="botao" onClick={aoDesfazer}>
            Desfazer
          </button>
        )}
        <motion.button
          type="button"
          className="botao principal grande"
          onClick={aoVoltar}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          transition={mola.viva}
        >
          Voltar ao início
        </motion.button>
      </motion.div>
    </motion.section>
  )
}
