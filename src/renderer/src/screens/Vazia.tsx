export function Vazia({ aoVoltar }: { aoVoltar: () => void }): React.JSX.Element {
  return (
    <section className="tela">
      <h1>Esta pasta já está organizada. Nada para mover.</h1>
      <div className="acoes">
        <button type="button" className="botao principal" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </div>
    </section>
  )
}
