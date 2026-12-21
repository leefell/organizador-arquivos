import { useEffect, useReducer, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useIsPresent } from 'motion/react'
import type { Plano, Progresso } from '../../main/core/types'
import { motivoDaFalha, reduzir, type Tela } from './state'
import { proximaExibida } from './motion/exibicao'
import { tela as varianteTela } from './motion/variantes'
import { Inicio } from './screens/Inicio'
import { Previa } from './screens/Previa'
import { Organizando, type GrupoPalco } from './screens/Organizando'
import { Concluido } from './screens/Concluido'
import { Desfeito } from './screens/Desfeito'
import { Vazia } from './screens/Vazia'
import { Recuperacao } from './screens/Recuperacao'
import { Erro } from './screens/Erro'

const inicial: Tela = { tipo: 'inicio' }

// Telas que dividem a mesma cena: a área de soltar vira a prévia sem trocar de cena.
function cena(t: Tela): string {
  return t.tipo === 'inicio' || t.tipo === 'carregando' || t.tipo === 'previa' ? 'escolha' : t.tipo
}

// Na volta, cada cartão começa com o que foi para ele (o plano menos os pulados).
function gruposDaVolta(plano: Plano | null, pulados: string[]): GrupoPalco[] {
  if (!plano) return []
  const fora = new Set(pulados.map((n) => n.toLowerCase()))
  return plano.grupos
    .map((g) => ({
      categoria: g.categoria,
      nomePasta: g.nomePasta,
      inicial: g.arquivos.filter((a) => !fora.has(a.toLowerCase())).length
    }))
    .filter((g) => g.inicial > 0)
}

function App(): React.JSX.Element {
  const [tela, enviar] = useReducer(reduzir, inicial)
  // Todos os progressos da execução atual: a tela de organizar toca essa fita no seu ritmo.
  const fita = useRef<Progresso[]>([])
  // A última organização concluída, para a volta saber de quais cartões os arquivos saem.
  const [ultima, setUltima] = useState<{ plano: Plano; pulados: string[] } | null>(null)

  // A tela exibida segura "organizando/desfazendo" até a animação alcançar o trabalho real;
  // o resto passa direto. O redutor não muda.
  // A pasta da última organização que ainda dá para desfazer, mostrada no início.
  const [desfazivel, setDesfazivel] = useState<string | null>(null)
  const noInicio = tela.tipo === 'inicio'
  useEffect(() => {
    if (!noInicio) return
    let vivo = true
    window.organizador
      .ultimaOrganizacao()
      .then((r) => {
        if (vivo) setDesfazivel(r?.pasta ?? null)
      })
      .catch(() => {})
    return () => {
      vivo = false
      setDesfazivel(null)
    }
  }, [noInicio])

  const [exibida, setExibida] = useState<Tela>(tela)
  const proxima = proximaExibida(exibida, tela)
  if (proxima !== exibida) setExibida(proxima)
  if (tela.tipo === 'concluido' && ultima?.plano !== tela.plano)
    setUltima({ plano: tela.plano, pulados: tela.relatorio.pulados.map((p) => p.nome) })
  // Depois de desfeito, as contas do plano não valem mais (uma nova tentativa recomeça sem elas).
  if ((tela.tipo === 'inicio' || tela.tipo === 'desfeito') && ultima) setUltima(null)

  useEffect(() => {
    const api = window.organizador
    const parar = api.aoProgredir((p) => {
      fita.current.push(p)
      enviar({ tipo: 'progresso', p })
    })
    api
      .verificarInterrupcao()
      .then((r) => {
        if (r) enviar({ tipo: 'interrompida', pasta: r.pasta, movidos: r.movidos })
      })
      .catch(() => {})
    return parar
  }, [])

  // Uma ação do usuário por vez: um clique a mais (inclusive na tela que está saindo) não
  // dispara de novo o que já está em andamento.
  const ocupado = useRef(false)
  const umaPorVez =
    <A extends unknown[]>(fn: (...args: A) => Promise<void>) =>
    async (...args: A): Promise<void> => {
      if (ocupado.current) return
      ocupado.current = true
      try {
        await fn(...args)
      } finally {
        ocupado.current = false
      }
    }

  // Uma falha de recuperação pendente leva direto à tela de recuperação.
  const falhar = async (e: unknown): Promise<void> => {
    const motivo = motivoDaFalha(e)
    if (motivo === 'recuperacao-pendente') {
      try {
        const r = await window.organizador.verificarInterrupcao()
        if (r) {
          enviar({ tipo: 'falhou', motivo })
          enviar({ tipo: 'interrompida', pasta: r.pasta, movidos: r.movidos })
          return
        }
      } catch {
        // Sem como checar agora: cai na tela de falha, que leva de volta ao início.
      }
    }
    enviar({ tipo: 'falhou', motivo })
  }

  const olharSemTrava = async (pasta: string): Promise<void> => {
    enviar({ tipo: 'escolheu', pasta })
    try {
      const r = await window.organizador.previsualizar(pasta)
      enviar(r.ok ? { tipo: 'previaPronta', plano: r.plano } : { tipo: 'previaErro', erro: r.erro })
    } catch (e) {
      await falhar(e)
    }
  }

  const olhar = umaPorVez(olharSemTrava)

  const escolher = umaPorVez(async (): Promise<void> => {
    const pasta = await window.organizador.escolherPasta()
    if (pasta) await olharSemTrava(pasta)
  })

  const organizar = umaPorVez(async (): Promise<void> => {
    fita.current = []
    enviar({ tipo: 'confirmou' })
    try {
      enviar({ tipo: 'terminou', relatorio: await window.organizador.organizar() })
    } catch (e) {
      await falhar(e)
    }
  })

  const desfazer = umaPorVez(async (): Promise<void> => {
    fita.current = []
    enviar({ tipo: 'desfazer' })
    try {
      enviar({ tipo: 'desfez', relatorio: await window.organizador.desfazer() })
      if (await window.organizador.temDesfazer()) enviar({ tipo: 'aindaPodeDesfazer' })
    } catch (e) {
      await falhar(e)
    }
  })

  const manterAssim = umaPorVez(async (): Promise<void> => {
    try {
      await window.organizador.manterAssim()
      enviar({ tipo: 'voltarInicio' })
    } catch (e) {
      await falhar(e)
    }
  })

  const voltar = (): void => enviar({ tipo: 'voltarInicio' })

  return (
    <MotionConfig reducedMotion="user">
      <main className="app">
        <AnimatePresence mode="wait">
          <Cena key={cena(exibida)}>
            <Conteudo
              tela={exibida}
              fita={fita}
              fim={exibida !== tela}
              gruposVolta={gruposDaVolta(ultima?.plano ?? null, ultima?.pulados ?? [])}
              desfazivel={desfazivel}
              alcancou={() => setExibida(tela)}
              escolher={escolher}
              soltar={olhar}
              organizar={organizar}
              desfazer={desfazer}
              manterAssim={manterAssim}
              voltar={voltar}
            />
          </Cena>
        </AnimatePresence>
      </main>
    </MotionConfig>
  )
}

// A cena que está saindo continua visível por um instante, mas não aceita mais cliques.
function Cena({ children }: { children: React.ReactNode }): React.JSX.Element {
  const presente = useIsPresent()
  return (
    <motion.div
      className="cena"
      variants={varianteTela}
      initial="inicial"
      animate="visivel"
      exit="saindo"
      style={{ pointerEvents: presente ? 'auto' : 'none' }}
    >
      {children}
    </motion.div>
  )
}

interface ConteudoProps {
  tela: Tela
  fita: React.RefObject<Progresso[]>
  fim: boolean
  gruposVolta: GrupoPalco[]
  desfazivel: string | null
  alcancou: () => void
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
    case 'carregando':
    case 'previa':
      return (
        <LayoutGroup>
          <AnimatePresence mode="popLayout" initial={false}>
            {tela.tipo === 'previa' ? (
              <Previa
                key="previa"
                plano={tela.plano}
                aoOrganizar={a.organizar}
                aoCancelar={a.voltar}
              />
            ) : (
              <Inicio
                key="inicio"
                carregando={tela.tipo === 'carregando'}
                desfazivel={a.desfazivel}
                aoEscolher={a.escolher}
                aoSoltar={a.soltar}
                aoDesfazer={a.desfazer}
              />
            )}
          </AnimatePresence>
        </LayoutGroup>
      )
    case 'vazia':
      return <Vazia aoVoltar={a.voltar} />
    case 'organizando':
      return (
        <Organizando
          titulo="Organizando…"
          sentido="ida"
          grupos={tela.plano.grupos.map((g) => ({
            categoria: g.categoria,
            nomePasta: g.nomePasta
          }))}
          fita={a.fita}
          fim={a.fim}
          aoTerminar={a.alcancou}
        />
      )
    case 'concluido':
      return (
        <Concluido
          relatorio={tela.relatorio}
          plano={tela.plano}
          aoDesfazer={a.desfazer}
          aoVoltar={a.voltar}
        />
      )
    case 'desfazendo':
      return (
        <Organizando
          titulo="Desfazendo…"
          sentido="volta"
          grupos={a.gruposVolta}
          fita={a.fita}
          fim={a.fim}
          aoTerminar={a.alcancou}
        />
      )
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
