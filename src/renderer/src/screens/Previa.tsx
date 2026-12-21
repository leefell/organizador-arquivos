import type { Plano } from '../../../main/core/types'

const LIMITE = 8

interface Props {
  plano: Plano
  aoOrganizar: () => void
  aoCancelar: () => void
}

export function Previa({ plano, aoOrganizar, aoCancelar }: Props): React.JSX.Element {
  return (
    <section className="tela">
      <h1>Veja como vai ficar</h1>
      <p className="dica">{plano.pasta}</p>
      <div className="categorias">
        {plano.grupos.map((g) => (
          <article key={g.categoria} className="categoria">
            <h2>
              {g.nomePasta} <span className="contagem">{g.arquivos.length}</span>
            </h2>
            <ul>
              {g.arquivos.slice(0, LIMITE).map((nome) => (
                <li key={nome}>{nome}</li>
              ))}
            </ul>
            {g.arquivos.length > LIMITE && (
              <p className="dica">+ {g.arquivos.length - LIMITE} outros</p>
            )}
          </article>
        ))}
      </div>
      <div className="acoes">
        <button type="button" className="botao principal" onClick={aoOrganizar}>
          Organizar
        </button>
        <button type="button" className="botao" onClick={aoCancelar}>
          Cancelar
        </button>
      </div>
    </section>
  )
}
