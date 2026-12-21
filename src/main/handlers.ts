import type { ErroPasta, Plano, Progresso, Relatorio } from './core/types'
import type { DiarioStore } from './core/journal'
import type { LerOcultos } from './core/hidden'
import { validarPasta, varrer } from './core/scan'
import { montarPlano } from './core/plan'
import { executar } from './core/execute'
import { desfazer, manterAssim, verificarInterrupcao } from './core/undo'

export type ResultadoPrevia = { ok: true; plano: Plano } | { ok: false; erro: ErroPasta }

export interface DepsHandlers {
  store: DiarioStore
  lerOcultos?: LerOcultos
  onProgresso?: (p: Progresso) => void
  /** Pastas que nunca podem ser organizadas (com o que há dentro): a do programa e a dos dados. */
  pastasProibidas?: string[]
}

export interface Handlers {
  previsualizar(pasta: string): Promise<ResultadoPrevia>
  organizar(): Promise<Relatorio>
  desfazer(): Promise<Relatorio>
  temDesfazer(): Promise<boolean>
  /** A pasta da última organização, se ela ainda pode ser desfeita (também depois de reabrir). */
  ultimaOrganizacao(): Promise<{ pasta: string } | null>
  verificarInterrupcao(): Promise<{ pasta: string; movidos: number } | null>
  manterAssim(): Promise<void>
}

export function criarHandlers(deps: DepsHandlers): Handlers {
  const { store, lerOcultos, onProgresso, pastasProibidas = [] } = deps
  // O plano fica só no processo principal: o renderer nunca envia caminhos para organizar.
  let planoAtual: Plano | null = null

  return {
    async previsualizar(pasta) {
      planoAtual = null
      const erro = await validarPasta(pasta, pastasProibidas)
      if (erro) return { ok: false, erro }
      try {
        const arquivos = await varrer(pasta, lerOcultos)
        const plano = await montarPlano(pasta, arquivos)
        planoAtual = plano
        return { ok: true, plano }
      } catch (e) {
        const code = (e as NodeJS.ErrnoException)?.code
        return { ok: false, erro: code === 'EPERM' || code === 'EACCES' ? 'sem-permissao' : 'pasta-inexistente' }
      }
    },

    async organizar() {
      // Pega o plano antes de qualquer await: duas chamadas seguidas nunca executam o mesmo plano.
      const plano = planoAtual
      planoAtual = null
      if (!plano) throw new Error('sem-previa')
      return executar(plano, store, onProgresso)
    },

    desfazer: () => desfazer(store, onProgresso),

    async temDesfazer() {
      return (await store.ler())?.estado === 'concluido'
    },

    async ultimaOrganizacao() {
      const d = await store.ler()
      return d?.estado === 'concluido' ? { pasta: d.pasta } : null
    },

    async verificarInterrupcao() {
      const d = await verificarInterrupcao(store)
      if (!d) return null
      return { pasta: d.pasta, movidos: d.itens.filter((i) => i.estado === 'movido').length }
    },

    manterAssim: () => manterAssim(store)
  }
}
