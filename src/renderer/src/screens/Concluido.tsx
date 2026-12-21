import type { Relatorio } from '../../../main/core/types'
import { contar } from '../texto'
import { Pulados } from './Pulados'

interface Props {
  relatorio: Relatorio
  aoDesfazer: () => void
  aoVoltar: () => void
}

export function Concluido({ relatorio, aoDesfazer, aoVoltar }: Props): React.JSX.Element {
  return (
    <section className="tela">
      <h1>
        Pronto! {relatorio.movidos}{' '}
        {contar(relatorio.movidos, 'arquivo organizado', 'arquivos organizados')}.
      </h1>
      <Pulados itens={relatorio.pulados} />
      <div className="acoes">
        <button type="button" className="botao" onClick={aoDesfazer}>
          Desfazer
        </button>
        <button type="button" className="botao principal" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </div>
    </section>
  )
}
