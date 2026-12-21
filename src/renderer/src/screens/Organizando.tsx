import type { Progresso } from '../../../main/core/types'

interface Props {
  titulo: string
  progresso: Progresso | null
}

export function Organizando({ titulo, progresso }: Props): React.JSX.Element {
  return (
    <section className="tela">
      <h1>{titulo}</h1>
      {progresso ? (
        <>
          <progress value={progresso.feitos} max={progresso.total} />
          <p className="dica">
            {progresso.feitos} de {progresso.total} — {progresso.nome}
          </p>
        </>
      ) : (
        <progress />
      )}
    </section>
  )
}
