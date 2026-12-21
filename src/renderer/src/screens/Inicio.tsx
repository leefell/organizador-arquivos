import { useState } from 'react'

interface Props {
  aoEscolher: () => void
  aoSoltar: (pasta: string) => void
}

export function Inicio({ aoEscolher, aoSoltar }: Props): React.JSX.Element {
  const [sobre, setSobre] = useState(false)

  return (
    <section
      className={`tela area-solta${sobre ? ' sobre' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setSobre(true)
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault()
        setSobre(false)
        const arquivo = e.dataTransfer.files[0]
        if (arquivo) aoSoltar(window.organizador.caminhoDoArquivoArrastado(arquivo))
      }}
    >
      <h1>Qual pasta você quer organizar?</h1>
      <button type="button" className="botao principal" onClick={aoEscolher}>
        Escolher pasta
      </button>
      <p className="dica">ou arraste uma pasta para cá</p>
    </section>
  )
}
