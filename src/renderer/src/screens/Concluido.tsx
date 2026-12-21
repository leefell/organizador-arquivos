import { motion } from 'motion/react'
import type { Categoria, Plano, Relatorio } from '../../../main/core/types'
import { IconeCategoria } from '../components/IconeCategoria'
import { Selo } from '../components/Selo'
import { cascata, mola, surgir } from '../motion/variantes'
import { contar } from '../texto'
import { Pulados } from './Pulados'

interface Props {
  relatorio: Relatorio
  plano: Plano
  aoDesfazer: () => void
  aoVoltar: () => void
}

// Quantos arquivos ficaram em cada pasta: o plano menos os que foram pulados.
function resumo(
  plano: Plano,
  relatorio: Relatorio
): { categoria: Categoria; nome: string; n: number }[] {
  const pulados = new Set(relatorio.pulados.map((p) => p.nome.toLowerCase()))
  return plano.grupos
    .map((g) => ({
      categoria: g.categoria,
      nome: g.nomePasta,
      n: g.arquivos.filter((a) => !pulados.has(a.toLowerCase())).length
    }))
    .filter((g) => g.n > 0)
}

export function Concluido({ relatorio, plano, aoDesfazer, aoVoltar }: Props): React.JSX.Element {
  return (
    <motion.section className="tela concluido" variants={cascata(0.07, 0.35)}>
      <Selo desenho="certo" />
      <motion.h1 variants={surgir}>
        Pronto! {relatorio.movidos}{' '}
        {contar(relatorio.movidos, 'arquivo organizado', 'arquivos organizados')}.
      </motion.h1>
      <motion.ul className="resumo" variants={cascata(0.05)}>
        {resumo(plano, relatorio).map((g) => (
          <motion.li key={g.categoria} variants={surgir}>
            <IconeCategoria categoria={g.categoria} tamanho={26} />
            <span>{g.nome}</span>
            <strong>{g.n}</strong>
          </motion.li>
        ))}
      </motion.ul>
      <Pulados itens={relatorio.pulados} />
      <motion.div className="acoes" variants={surgir}>
        <motion.button
          type="button"
          className="botao principal grande"
          onClick={aoDesfazer}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          transition={mola.viva}
        >
          Desfazer
        </motion.button>
        <button type="button" className="botao" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </motion.div>
      <motion.p className="dica" variants={surgir}>
        Mudou de ideia? O Desfazer devolve tudo para onde estava.
      </motion.p>
    </motion.section>
  )
}
