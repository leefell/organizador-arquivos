import type { Relatorio } from '../../../main/core/types'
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
    <section className="tela">
      <h1>
        Tudo certo! {relatorio.movidos}{' '}
        {contar(relatorio.movidos, 'arquivo voltou para o lugar', 'arquivos voltaram para o lugar')}
        .
      </h1>
      <Pulados itens={relatorio.pulados} />
      {podeDesfazer && (
        <p>
          Alguns arquivos não puderam voltar agora. Feche os programas que estão usando eles e tente
          de novo.
        </p>
      )}
      <div className="acoes">
        {podeDesfazer && (
          <button type="button" className="botao" onClick={aoDesfazer}>
            Desfazer
          </button>
        )}
        <button type="button" className="botao principal" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </div>
    </section>
  )
}
