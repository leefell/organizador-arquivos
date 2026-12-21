import { motion } from 'motion/react'
import { cascata, surgir } from '../motion/variantes'
import type { ErroPasta } from '../../../main/core/types'
import type { MotivoFalha } from '../state'

const TEXTO_PASTA: Record<ErroPasta, string> = {
  'pasta-proibida':
    'Essa pasta é do sistema e não pode ser organizada. Escolha outra, como Downloads ou Documentos.',
  'pasta-inexistente': 'Não encontramos essa pasta. Escolha outra.',
  'sem-permissao': 'O Windows não deixou abrir essa pasta. Escolha outra.',
  'nao-e-pasta': 'Isso é um arquivo. Arraste uma pasta.'
}

const TEXTO_FALHA: Record<MotivoFalha, string> = {
  'sem-previa': 'A pasta mudou. Vamos olhar de novo antes de organizar.',
  'organizacao-em-andamento': 'Já tem uma organização acontecendo. Espere ela terminar.',
  'recuperacao-pendente':
    'A última organização foi interrompida. Resolva isso antes de começar outra.',
  'nada-para-desfazer': 'Não há nada para desfazer.',
  desconhecido: 'Algo deu errado. Nenhum arquivo foi perdido. Tente de novo.'
}

type Props = { aoVoltar: () => void } & (
  { erro: ErroPasta; motivo?: undefined } | { motivo: MotivoFalha; erro?: undefined }
)

export function Erro({ erro, motivo, aoVoltar }: Props): React.JSX.Element {
  const texto = erro ? TEXTO_PASTA[erro] : TEXTO_FALHA[motivo as MotivoFalha]
  return (
    <motion.section className="tela" variants={cascata(0.08, 0.1)}>
      <motion.h1 variants={surgir}>{texto}</motion.h1>
      <motion.div className="acoes" variants={surgir}>
        <button type="button" className="botao principal" onClick={aoVoltar}>
          Voltar ao início
        </button>
      </motion.div>
    </motion.section>
  )
}
