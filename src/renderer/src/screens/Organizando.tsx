import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import type { Categoria, Progresso } from '../../../main/core/types'
import { IconeCategoria } from '../components/IconeCategoria'
import { ArquivoVoando, type Ponto } from '../motion/ArquivoVoando'
import { deveAnimar } from '../motion/amostra'
import { cartao, cascata, surgir } from '../motion/variantes'

export interface GrupoPalco {
  categoria: Categoria
  nomePasta: string
  // Quantos arquivos o cartão tem ao começar (na volta). Sem valor, o cartão não mostra conta.
  inicial?: number
}

interface Props {
  titulo: string
  // ida: os arquivos saem do centro e vão para os cartões; volta: o inverso.
  sentido: 'ida' | 'volta'
  grupos: GrupoPalco[]
  // Todos os progressos desta execução, na ordem em que chegaram.
  fita: React.RefObject<Progresso[]>
  // O trabalho de verdade já acabou; falta só a animação alcançar.
  fim: boolean
  aoTerminar: () => void
}

interface Voo {
  id: number
  nome: string
  categoria: Categoria
  de: Ponto
  para: Ponto
}

interface Quadro {
  feitos: number
  total: number
  nome: string
  passaram: Partial<Record<Categoria, number>>
  pulsos: Partial<Record<Categoria, number>>
}

// A fita dura POR_ARQUIVO por arquivo, no máximo DURACAO_MAXIMA, nunca à frente do real:
// ~17 arquivos chegam ao Concluído em cerca de 2 s.
const DURACAO_MAXIMA = 1200
const POR_ARQUIVO = 40
const ESPERA_CARTOES = 250
// Pausa depois do último pouso, antes de mostrar o resultado.
const ASSENTAR = 100
// Intervalo mínimo entre dois voos: evita uma fila de arquivos colados uns nos outros.
const INTERVALO_VOO = 40
// Com o trabalho real terminado, o resultado aparece em no máximo isto, aconteça o que for.
const VIGIA = 3000

export function Organizando({
  titulo,
  sentido,
  grupos,
  fita,
  fim,
  aoTerminar
}: Props): React.JSX.Element {
  const reduzido = useReducedMotion() ?? false
  const [categorias, setCategorias] = useState<GrupoPalco[]>(grupos)
  const [quadro, setQuadro] = useState<Quadro>({
    feitos: 0,
    total: 0,
    nome: '',
    passaram: {},
    pulsos: {}
  })
  const [voos, setVoos] = useState<Voo[]>([])

  const palco = useRef<HTMLDivElement>(null)
  const origem = useRef<HTMLDivElement>(null)
  const cartoes = useRef(new Map<Categoria, HTMLDivElement>())
  const posicoes = useRef(new Map<Categoria | 'origem', Ponto>())
  const fimRef = useRef(fim)
  const emVoo = useRef(0)
  const terminarRef = useRef(aoTerminar)
  const terminado = useRef(false)
  useEffect(() => {
    fimRef.current = fim
    terminarRef.current = aoTerminar
  })

  // Mostra o resultado uma única vez, venha o pedido da fita, de um clique ou do vigia.
  const concluir = useCallback((): void => {
    if (terminado.current) return
    terminado.current = true
    terminarRef.current()
  }, [])

  // Nunca prender a pessoa: com o trabalho feito, um clique ou tecla pula direto ao resultado,
  // e o vigia garante o resultado mesmo se a animação travar.
  useEffect(() => {
    if (!fim) return
    const pular = (): void => concluir()
    const vigia = window.setTimeout(concluir, VIGIA)
    window.addEventListener('pointerdown', pular)
    window.addEventListener('keydown', pular)
    return () => {
      window.clearTimeout(vigia)
      window.removeEventListener('pointerdown', pular)
      window.removeEventListener('keydown', pular)
    }
  }, [fim, concluir])

  // Uma leitura de layout por cartão, guardada; refeita só quando o layout muda.
  const medir = useCallback((): void => {
    const p = palco.current
    if (!p) return
    const base = p.getBoundingClientRect()
    const centro = (el: HTMLElement): Ponto => {
      const r = el.getBoundingClientRect()
      return { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height / 2 }
    }
    posicoes.current.clear()
    if (origem.current) posicoes.current.set('origem', centro(origem.current))
    for (const [c, el] of cartoes.current) posicoes.current.set(c, centro(el))
  }, [])

  useLayoutEffect(medir, [medir, categorias])
  useEffect(() => {
    const p = palco.current
    if (!p) return
    const observador = new ResizeObserver(medir)
    observador.observe(p)
    return () => observador.disconnect()
  }, [medir])

  // Quantos arquivos já chegaram a (ida) ou saíram de (volta) cada cartão.
  const contas = useRef<Partial<Record<Categoria, number>>>({})
  const marcar = useCallback((c: Categoria, pulso: boolean): void => {
    contas.current = { ...contas.current, [c]: (contas.current[c] ?? 0) + 1 }
    const passaram = contas.current
    setQuadro((q) => ({
      ...q,
      passaram,
      pulsos: pulso ? { ...q.pulsos, [c]: (q.pulsos[c] ?? 0) + 1 } : q.pulsos
    }))
  }, [])

  // Na ida o cartão só conta o arquivo animado quando ele pousa.
  const pousou = useCallback(
    (id: number, categoria: Categoria): void => {
      emVoo.current--
      setVoos((v) => v.filter((x) => x.id !== id))
      if (sentido === 'ida') marcar(categoria, true)
    },
    [sentido, marcar]
  )

  // Toca a fita: avança no máximo no ritmo mínimo, nunca à frente do progresso real.
  useEffect(() => {
    let cursor = 0
    let idVoo = 0
    let quadroId = 0
    let espera = 0
    let ultimoVoo = -Infinity
    const conhecidas = new Set(grupos.map((g) => g.categoria))
    // Deixa os cartões entrarem antes do primeiro arquivo sair.
    const inicio = performance.now() + (reduzido ? 0 : ESPERA_CARTOES)

    // Um erro num quadro não pode parar a fita: o próximo quadro é sempre agendado.
    const passo = (agora: number): void => {
      let continuar = true
      try {
        continuar = tocar(agora)
      } finally {
        if (continuar) quadroId = requestAnimationFrame(passo)
      }
    }

    const tocar = (agora: number): boolean => {
      if (agora < inicio) return true
      const eventos = fita.current
      const total = eventos.at(-1)?.total ?? 0
      const duracao = reduzido ? 300 : Math.min(DURACAO_MAXIMA, POR_ARQUIVO * total)
      const ritmo = duracao > 0 ? Math.floor((total * (agora - inicio)) / duracao) : total
      const ate = Math.min(eventos.length, Math.max(ritmo, 1))
      const novos: Voo[] = []

      for (; cursor < ate; cursor++) {
        const p = eventos[cursor]
        if (!conhecidas.has(p.categoria)) {
          conhecidas.add(p.categoria)
          setCategorias((cs) => [...cs, { categoria: p.categoria, nomePasta: p.categoria }])
        }
        const cartaoPos = posicoes.current.get(p.categoria)
        const centro = posicoes.current.get('origem')
        const voa =
          !reduzido &&
          deveAnimar(p.feitos - 1, p.total) &&
          agora - ultimoVoo >= INTERVALO_VOO &&
          cartaoPos &&
          centro
        if (!voa) {
          marcar(p.categoria, false)
          continue
        }
        ultimoVoo = agora
        if (sentido === 'volta') marcar(p.categoria, true)
        novos.push({
          id: idVoo++,
          nome: p.nome,
          categoria: p.categoria,
          de: sentido === 'ida' ? centro : cartaoPos,
          para: sentido === 'ida' ? cartaoPos : centro
        })
      }

      if (novos.length) {
        emVoo.current += novos.length
        setVoos((v) => [...v, ...novos])
      }
      const ultimo = eventos[cursor - 1]
      if (ultimo) {
        const feitos = cursor
        setQuadro((q) =>
          q.feitos === feitos && q.total === total ? q : { ...q, feitos, total, nome: ultimo.nome }
        )
      }

      if (fimRef.current && cursor >= eventos.length && emVoo.current === 0) {
        espera = window.setTimeout(concluir, reduzido ? 0 : ASSENTAR)
        return false
      }
      return true
    }
    quadroId = requestAnimationFrame(passo)
    return () => {
      cancelAnimationFrame(quadroId)
      window.clearTimeout(espera)
    }
    // A fita é tocada uma vez por execução, do começo ao fim, a partir da montagem.
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const fracao = quadro.total ? quadro.feitos / quadro.total : 0

  return (
    <section className="tela organizando">
      <motion.header className="cabecalho" variants={surgir}>
        <h1>{titulo}</h1>
        <p className="dica contador-total" aria-live="polite">
          {quadro.total ? `${quadro.feitos} de ${quadro.total}` : 'Começando…'}
        </p>
      </motion.header>
      <motion.p
        className="dica pular"
        initial={false}
        animate={{ opacity: fim ? 1 : 0 }}
        transition={{ type: 'spring', visualDuration: 0.3, bounce: 0 }}
        aria-hidden={!fim}
      >
        Já terminou. Clique em qualquer lugar para ver o resultado.
      </motion.p>

      <div className="palco-voo" ref={palco}>
        <div className="origem-lugar" ref={origem}>
          <motion.div className="origem" variants={surgir}>
            <Pilha sentido={sentido} />
            <span className="origem-nome">{quadro.nome || '\u00a0'}</span>
          </motion.div>
        </div>

        <motion.div className="grade-destinos" variants={cascata(0.05, 0.1)}>
          {categorias.map((g) => (
            <div
              key={g.categoria}
              className="destino-lugar"
              ref={(el) => {
                if (el) cartoes.current.set(g.categoria, el)
                else cartoes.current.delete(g.categoria)
              }}
            >
              <Destino
                grupo={g}
                sentido={sentido}
                passaram={quadro.passaram[g.categoria] ?? 0}
                pulsos={quadro.pulsos[g.categoria] ?? 0}
                reduzido={reduzido}
              />
            </div>
          ))}
        </motion.div>

        <div className="camada-voo">
          {voos.map((v) => (
            <ArquivoVoando
              key={v.id}
              nome={v.nome}
              categoria={v.categoria}
              de={v.de}
              para={v.para}
              aoChegar={() => pousou(v.id, v.categoria)}
            />
          ))}
        </div>
      </div>

      <motion.div
        className="barra"
        variants={surgir}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={quadro.total}
        aria-valuenow={quadro.feitos}
      >
        <Preenchimento fracao={fracao} reduzido={reduzido} />
      </motion.div>
    </section>
  )
}

function Preenchimento({
  fracao,
  reduzido
}: {
  fracao: number
  reduzido: boolean
}): React.JSX.Element {
  const escala = useSpring(0, { visualDuration: 0.4, bounce: 0 })
  // Com movimento reduzido a barra salta ao valor, sem deslizar.
  useEffect(() => {
    if (reduzido) escala.jump(fracao)
    else escala.set(fracao)
  }, [escala, fracao, reduzido])
  return <motion.div className="barra-cheia" style={{ scaleX: escala }} />
}

interface DestinoProps {
  grupo: GrupoPalco
  sentido: 'ida' | 'volta'
  passaram: number
  pulsos: number
  reduzido: boolean
}

function Destino({ grupo, sentido, passaram, pulsos, reduzido }: DestinoProps): React.JSX.Element {
  const escala = useMotionValue(1)
  const pulso = useRef<{ stop: () => void } | null>(null)
  useEffect(() => () => pulso.current?.stop(), [])
  useEffect(() => {
    // Se o cartão ainda está pulsando, deixa o pulso terminar em vez de empilhar outro.
    if (pulsos === 0 || reduzido || Math.abs(escala.get() - 1) > 0.01) return
    // Um empurrão de velocidade: o cartão cresce ~6% e volta, como quem recebe algo.
    pulso.current = animate(escala, 1, {
      type: 'spring',
      velocity: 2.1,
      stiffness: 520,
      damping: 15
    })
  }, [pulsos, escala, reduzido])

  const conta =
    sentido === 'ida'
      ? passaram
      : grupo.inicial === undefined
        ? undefined
        : Math.max(0, grupo.inicial - passaram)

  return (
    <motion.div className="destino" variants={cartao} style={{ scale: escala }}>
      <IconeCategoria categoria={grupo.categoria} tamanho={40} />
      <span className="destino-nome">{grupo.nomePasta}</span>
      <span className="destino-conta">{conta ?? '\u00a0'}</span>
    </motion.div>
  )
}

function Pilha({ sentido }: { sentido: 'ida' | 'volta' }): React.JSX.Element {
  return (
    <svg className="pilha" viewBox="0 0 64 52" width="64" height="52" aria-hidden="true">
      <path
        d="M6 12a4 4 0 0 1 4-4h14l5 5h25a4 4 0 0 1 4 4v27a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z"
        className="pilha-fundo"
      />
      <path d="M6 20h52v24a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" className="pilha-frente" />
      <path
        d={sentido === 'ida' ? 'M32 40V27m-6 6l6-6 6 6' : 'M32 27v13m-6-6l6 6 6-6'}
        className="pilha-seta"
      />
    </svg>
  )
}
