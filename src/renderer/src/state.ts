import type { ErroPasta, Plano, Progresso, Relatorio } from '../../main/core/types'

export type MotivoFalha =
  | 'sem-previa'
  | 'organizacao-em-andamento'
  | 'recuperacao-pendente'
  | 'nada-para-desfazer'
  | 'desconhecido'

export type Tela =
  | { tipo: 'inicio' }
  | { tipo: 'carregando'; pasta: string }
  | { tipo: 'previa'; plano: Plano }
  | { tipo: 'vazia'; pasta: string }
  | { tipo: 'organizando'; plano: Plano; progresso: Progresso | null }
  | { tipo: 'concluido'; relatorio: Relatorio; plano: Plano }
  | { tipo: 'desfazendo'; progresso: Progresso | null }
  | { tipo: 'desfeito'; relatorio: Relatorio; podeDesfazer: boolean }
  | { tipo: 'recuperacao'; pasta: string; movidos: number }
  | { tipo: 'erro'; erro: ErroPasta }
  | { tipo: 'falha'; motivo: MotivoFalha }

export type Acao =
  | { tipo: 'escolheu'; pasta: string }
  | { tipo: 'previaPronta'; plano: Plano }
  | { tipo: 'previaErro'; erro: ErroPasta }
  | { tipo: 'confirmou' }
  | { tipo: 'progresso'; p: Progresso }
  | { tipo: 'terminou'; relatorio: Relatorio }
  | { tipo: 'desfazer' }
  | { tipo: 'desfez'; relatorio: Relatorio }
  | { tipo: 'aindaPodeDesfazer' }
  | { tipo: 'interrompida'; pasta: string; movidos: number }
  | { tipo: 'falhou'; motivo: MotivoFalha }
  | { tipo: 'voltarInicio' }

const MOTIVOS: Exclude<MotivoFalha, 'desconhecido'>[] = [
  'sem-previa',
  'organizacao-em-andamento',
  'recuperacao-pendente',
  'nada-para-desfazer'
]

// O Electron embrulha o erro ("Error invoking remote method '…': Error: sem-previa").
export function motivoDaFalha(e: unknown): MotivoFalha {
  const texto = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return MOTIVOS.find((m) => texto.includes(m)) ?? 'desconhecido'
}

export function reduzir(t: Tela, a: Acao): Tela {
  switch (a.tipo) {
    case 'escolheu':
      return t.tipo === 'inicio' ? { tipo: 'carregando', pasta: a.pasta } : t
    case 'previaPronta':
      if (t.tipo !== 'carregando') return t
      return a.plano.movimentos.length === 0
        ? { tipo: 'vazia', pasta: t.pasta }
        : { tipo: 'previa', plano: a.plano }
    case 'previaErro':
      return t.tipo === 'carregando' ? { tipo: 'erro', erro: a.erro } : t
    case 'confirmou':
      return t.tipo === 'previa' ? { tipo: 'organizando', plano: t.plano, progresso: null } : t
    case 'progresso':
      return t.tipo === 'organizando' || t.tipo === 'desfazendo' ? { ...t, progresso: a.p } : t
    case 'terminou':
      return t.tipo === 'organizando'
        ? { tipo: 'concluido', relatorio: a.relatorio, plano: t.plano }
        : t
    case 'desfazer':
      // No início, desfaz a última organização (o botão só aparece quando há uma).
      return t.tipo === 'inicio' ||
        t.tipo === 'concluido' ||
        t.tipo === 'recuperacao' ||
        (t.tipo === 'desfeito' && t.podeDesfazer)
        ? { tipo: 'desfazendo', progresso: null }
        : t
    case 'desfez':
      return t.tipo === 'desfazendo'
        ? { tipo: 'desfeito', relatorio: a.relatorio, podeDesfazer: false }
        : t
    case 'aindaPodeDesfazer':
      return t.tipo === 'desfeito' ? { ...t, podeDesfazer: true } : t
    case 'interrompida':
      return t.tipo === 'inicio' || t.tipo === 'falha'
        ? { tipo: 'recuperacao', pasta: a.pasta, movidos: a.movidos }
        : t
    case 'falhou':
      // Um clique a mais durante o trabalho é rejeitado pelo processo principal com estes
      // motivos; o trabalho de verdade continua e vai terminar, então a falha é ignorada.
      if (
        (t.tipo === 'organizando' || t.tipo === 'desfazendo') &&
        (a.motivo === 'sem-previa' || a.motivo === 'organizacao-em-andamento')
      )
        return t
      return t.tipo === 'carregando' ||
        t.tipo === 'organizando' ||
        t.tipo === 'desfazendo' ||
        t.tipo === 'recuperacao'
        ? { tipo: 'falha', motivo: a.motivo }
        : t
    case 'voltarInicio':
      return { tipo: 'inicio' }
  }
}
