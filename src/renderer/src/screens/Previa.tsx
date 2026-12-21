import { motion } from 'motion/react'
import type { GrupoPrevia, Plano } from '../../../main/core/types'
import { COR } from '../components/cores'
import { IconeCategoria } from '../components/IconeCategoria'
import { NumeroAnimado } from '../motion/NumeroAnimado'
import { cartao, cascata, mola, surgir } from '../motion/variantes'
import { contar } from '../texto'

const LIMITE = 5

interface Props {
  plano: Plano
  aoOrganizar: () => void
  aoCancelar: () => void
}

export function Previa({ plano, aoOrganizar, aoCancelar }: Props): React.JSX.Element {
  const total = plano.movimentos.length
  const [primeiro, ...resto] = plano.grupos

  return (
    <motion.section
      className="tela previa"
      initial="inicial"
      animate="visivel"
      exit={{ opacity: 0, transition: { duration: 0.2 } }}
      variants={cascata(0.06, 0.15)}
    >
      <motion.header className="cabecalho" variants={surgir}>
        <h1>Veja como vai ficar</h1>
        <p className="dica">
          {total} {contar(total, 'arquivo vai', 'arquivos vão')} para {plano.grupos.length}{' '}
          {contar(plano.grupos.length, 'pasta', 'pastas')} dentro de <strong>{plano.pasta}</strong>
        </p>
      </motion.header>

      <div className="categorias">
        {/* O primeiro cartão é o mesmo "palco" da tela inicial, que encolhe até aqui. */}
        <motion.article layoutId="palco" transition={mola.palco} className="categoria">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ type: 'spring', visualDuration: 0.4, bounce: 0, delay: 0.3 }}
          >
            <ConteudoCartao grupo={primeiro} indice={0} />
          </motion.div>
        </motion.article>
        {resto.map((g, i) => (
          <motion.article key={g.categoria} className="categoria" variants={cartao}>
            <ConteudoCartao grupo={g} indice={i + 1} />
          </motion.article>
        ))}
      </div>

      <motion.div className="acoes" variants={surgir}>
        <motion.button
          type="button"
          className="botao principal grande"
          onClick={aoOrganizar}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          transition={mola.viva}
        >
          Organizar
        </motion.button>
        <button type="button" className="botao" onClick={aoCancelar}>
          Cancelar
        </button>
      </motion.div>
    </motion.section>
  )
}

function ConteudoCartao({
  grupo,
  indice
}: {
  grupo: GrupoPrevia
  indice: number
}): React.JSX.Element {
  const atraso = 0.25 + indice * 0.06
  return (
    <>
      <h2>
        <IconeCategoria categoria={grupo.categoria} />
        <span className="categoria-titulo">
          <span className="categoria-nome">{grupo.nomePasta}</span>
          <span className="contagem">
            <NumeroAnimado valor={grupo.arquivos.length} atraso={atraso} />{' '}
            {contar(grupo.arquivos.length, 'arquivo', 'arquivos')}
          </span>
        </span>
      </h2>
      <motion.ul
        initial="inicial"
        animate="visivel"
        variants={cascata(0.05, atraso + 0.1)}
        style={{ '--cor': COR[grupo.categoria] } as React.CSSProperties}
      >
        {grupo.arquivos.slice(0, LIMITE).map((nome) => (
          <motion.li key={nome} variants={surgir}>
            {nome}
          </motion.li>
        ))}
      </motion.ul>
      {grupo.arquivos.length > LIMITE && (
        <p className="dica mais">
          + {grupo.arquivos.length - LIMITE}{' '}
          {contar(grupo.arquivos.length - LIMITE, 'outro', 'outros')}
        </p>
      )}
    </>
  )
}
