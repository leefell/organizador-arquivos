import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { mola } from '../motion/variantes'

interface Props {
  carregando: boolean
  /** Pasta da última organização que ainda pode ser desfeita, se houver. */
  desfazivel: string | null
  aoEscolher: () => void
  aoSoltar: (pasta: string) => void
  aoDesfazer: () => void
}

// Só o nome da pasta, sem o caminho inteiro ("C:\Users\Ana\Downloads" → "Downloads").
function nomeDaPasta(caminho: string): string {
  return caminho.split(/[\\/]/).filter(Boolean).pop() ?? caminho
}

// A área de soltar é o "palco": ao escolher a pasta ela se transforma no primeiro cartão da
// prévia (mesmo layoutId).
export function Inicio({
  carregando,
  desfazivel,
  aoEscolher,
  aoSoltar,
  aoDesfazer
}: Props): React.JSX.Element {
  const [sobre, setSobre] = useState(false)

  return (
    <motion.section className="tela inicio" exit={{ opacity: 0, transition: { duration: 0.2 } }}>
      <motion.div
        layoutId="palco"
        transition={mola.palco}
        className={`area-solta${sobre ? ' sobre' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          if (!carregando) setSobre(true)
        }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => {
          e.preventDefault()
          setSobre(false)
          const arquivo = e.dataTransfer.files[0]
          if (!arquivo || carregando) return
          // Algo que não está no disco (um trecho de texto, uma imagem de um site) não tem caminho.
          const caminho = window.organizador.caminhoDoArquivoArrastado(arquivo)
          if (caminho) aoSoltar(caminho)
        }}
      >
        <motion.div
          className="brilho"
          aria-hidden="true"
          initial={false}
          animate={{ opacity: sobre ? 1 : 0 }}
          transition={{ type: 'spring', visualDuration: 0.3, bounce: 0 }}
        />
        <Pasta aberta={sobre || carregando} />
        <AnimatePresence mode="wait" initial={false}>
          {carregando ? (
            <motion.div
              key="carregando"
              className="area-texto"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={mola.suave}
            >
              <h1>Olhando a pasta…</h1>
              <Pontinhos />
            </motion.div>
          ) : (
            <motion.div
              key="convite"
              className="area-texto"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={mola.suave}
            >
              <h1>Qual pasta você quer organizar?</h1>
              <p className="subtitulo">
                Nós separamos cada arquivo numa pasta pelo tipo: fotos, documentos, vídeos…
              </p>
              <motion.button
                type="button"
                className="botao principal grande"
                onClick={aoEscolher}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                transition={mola.viva}
              >
                Escolher pasta
              </motion.button>
              <p className="dica">ou arraste uma pasta para cá</p>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      <AnimatePresence initial={false}>
        {desfazivel && !carregando && (
          <motion.div
            key="desfazer-ultima"
            className="desfazer-ultima"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6, transition: { duration: 0.15 } }}
            transition={mola.suave}
          >
            <motion.button
              type="button"
              className="botao"
              onClick={aoDesfazer}
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              transition={mola.viva}
            >
              Desfazer a última organização
            </motion.button>
            <span>Pasta “{nomeDaPasta(desfazivel)}”</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}

function Pasta({ aberta }: { aberta: boolean }): React.JSX.Element {
  return (
    <motion.svg
      className="pasta-grande"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      aria-hidden="true"
      animate={{ y: aberta ? -6 : 0, scale: aberta ? 1.06 : 1 }}
      transition={mola.viva}
    >
      <path
        className="pasta-fundo"
        d="M10 20a8 8 0 0 1 8-8h26l10 10h48a8 8 0 0 1 8 8v50a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z"
      />
      <motion.g
        animate={{ y: aberta ? -10 : 0, rotate: aberta ? -4 : 0 }}
        transition={mola.viva}
        style={{ originX: '50%', originY: '100%' }}
      >
        <rect className="pasta-folha" x="24" y="22" width="54" height="40" rx="4" />
        <rect className="pasta-folha outra" x="42" y="18" width="54" height="40" rx="4" />
      </motion.g>
      <motion.path
        className="pasta-frente"
        d="M10 38h100v42a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8z"
        animate={{ skewX: aberta ? -6 : 0, scaleY: aberta ? 0.94 : 1 }}
        transition={mola.viva}
        style={{ originY: '100%' }}
      />
    </motion.svg>
  )
}

function Pontinhos(): React.JSX.Element {
  return (
    <div className="pontinhos" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          animate={{ y: [0, -7, 0], opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 0.9, repeat: Infinity, ease: 'easeInOut', delay: i * 0.15 }}
        />
      ))}
    </div>
  )
}
