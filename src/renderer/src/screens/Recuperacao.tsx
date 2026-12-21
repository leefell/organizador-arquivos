import { contar } from '../texto'

interface Props {
  movidos: number
  aoDesfazer: () => void
  aoManter: () => void
}

export function Recuperacao({ movidos, aoDesfazer, aoManter }: Props): React.JSX.Element {
  return (
    <section className="tela">
      <h1>
        A última organização foi interrompida. {movidos}{' '}
        {contar(movidos, 'arquivo já tinha sido movido', 'arquivos já tinham sido movidos')}.
      </h1>
      <div className="acoes">
        <button type="button" className="botao principal" onClick={aoDesfazer}>
          Desfazer o que foi feito
        </button>
        <button type="button" className="botao" onClick={aoManter}>
          Manter assim
        </button>
      </div>
    </section>
  )
}
