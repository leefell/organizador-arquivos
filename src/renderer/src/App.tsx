import { useEffect, useReducer } from 'react'
import { motivoDaFalha, reduzir, type Tela } from './state'
import { Inicio } from './screens/Inicio'
import { Previa } from './screens/Previa'
import { Organizando } from './screens/Organizando'
import { Concluido } from './screens/Concluido'
import { Desfeito } from './screens/Desfeito'
import { Vazia } from './screens/Vazia'
import { Recuperacao } from './screens/Recuperacao'
import { Erro } from './screens/Erro'

const inicial: Tela = { tipo: 'inicio' }

function App(): React.JSX.Element {
  const [tela, enviar] = useReducer(reduzir, inicial)

  useEffect(() => {
    const api = window.organizador
    const parar = api.aoProgredir((p) => enviar({ tipo: 'progresso', p }))
    api
      .verificarInterrupcao()
      .then((r) => {
        if (r) enviar({ tipo: 'interrompida', pasta: r.pasta, movidos: r.movidos })
      })
      .catch(() => {})
    return parar
  }, [])

  // Uma falha de recuperação pendente leva direto à tela de recuperação.
  const falhar = async (e: unknown): Promise<void> => {
    const motivo = motivoDaFalha(e)
    if (motivo === 'recuperacao-pendente') {
      const r = await window.organizador.verificarInterrupcao()
      if (r) {
        enviar({ tipo: 'falhou', motivo })
        enviar({ tipo: 'interrompida', pasta: r.pasta, movidos: r.movidos })
        return
      }
    }
    enviar({ tipo: 'falhou', motivo })
  }

  const olhar = async (pasta: string): Promise<void> => {
    enviar({ tipo: 'escolheu', pasta })
    try {
      const r = await window.organizador.previsualizar(pasta)
      enviar(r.ok ? { tipo: 'previaPronta', plano: r.plano } : { tipo: 'previaErro', erro: r.erro })
    } catch (e) {
      await falhar(e)
    }
  }

  const escolher = async (): Promise<void> => {
    const pasta = await window.organizador.escolherPasta()
    if (pasta) await olhar(pasta)
  }

  const organizar = async (): Promise<void> => {
    enviar({ tipo: 'confirmou' })
    try {
      enviar({ tipo: 'terminou', relatorio: await window.organizador.organizar() })
    } catch (e) {
      await falhar(e)
    }
  }

  const desfazer = async (): Promise<void> => {
    enviar({ tipo: 'desfazer' })
    try {
      enviar({ tipo: 'desfez', relatorio: await window.organizador.desfazer() })
      if (await window.organizador.temDesfazer()) enviar({ tipo: 'aindaPodeDesfazer' })
    } catch (e) {
      await falhar(e)
    }
  }

  const manterAssim = async (): Promise<void> => {
    try {
      await window.organizador.manterAssim()
      enviar({ tipo: 'voltarInicio' })
    } catch (e) {
      await falhar(e)
    }
  }

  const voltar = (): void => enviar({ tipo: 'voltarInicio' })

  return (
    <main className="app">
      <Conteudo
        tela={tela}
        escolher={escolher}
        soltar={olhar}
        organizar={organizar}
        desfazer={desfazer}
        manterAssim={manterAssim}
        voltar={voltar}
      />
    </main>
  )
}

interface ConteudoProps {
  tela: Tela
  escolher: () => void
  soltar: (pasta: string) => void
  organizar: () => void
  desfazer: () => void
  manterAssim: () => void
  voltar: () => void
}

function Conteudo({ tela, ...a }: ConteudoProps): React.JSX.Element {
  switch (tela.tipo) {
    case 'inicio':
      return <Inicio aoEscolher={a.escolher} aoSoltar={a.soltar} />
    case 'carregando':
      return (
        <section className="tela">
          <h1>Olhando a pasta…</h1>
          <progress />
        </section>
      )
    case 'previa':
      return <Previa plano={tela.plano} aoOrganizar={a.organizar} aoCancelar={a.voltar} />
    case 'vazia':
      return <Vazia aoVoltar={a.voltar} />
    case 'organizando':
      return <Organizando titulo="Organizando…" progresso={tela.progresso} />
    case 'concluido':
      return <Concluido relatorio={tela.relatorio} aoDesfazer={a.desfazer} aoVoltar={a.voltar} />
    case 'desfazendo':
      return <Organizando titulo="Desfazendo…" progresso={tela.progresso} />
    case 'desfeito':
      return (
        <Desfeito
          relatorio={tela.relatorio}
          podeDesfazer={tela.podeDesfazer}
          aoDesfazer={a.desfazer}
          aoVoltar={a.voltar}
        />
      )
    case 'recuperacao':
      return <Recuperacao movidos={tela.movidos} aoDesfazer={a.desfazer} aoManter={a.manterAssim} />
    case 'erro':
      return <Erro erro={tela.erro} aoVoltar={a.voltar} />
    case 'falha':
      return <Erro motivo={tela.motivo} aoVoltar={a.voltar} />
  }
}

export default App
