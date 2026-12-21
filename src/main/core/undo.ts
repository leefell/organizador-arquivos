import { promises as fs } from 'node:fs'
import path from 'node:path'
import { classificar } from './classify'
import { existe, fsPadrao, motivoDoErro, type FsOps } from './execute'
import type { DiarioStore } from './journal'
import { comTrava } from './trava'
import type { Diario, ItemDiario, ItemPulado, MotivoPulo, Progresso, Relatorio } from './types'

const temCodigo = (e: unknown): boolean => typeof (e as NodeJS.ErrnoException)?.code === 'string'

/**
 * Item `pendente` cujo arquivo já saiu da origem e está no destino: o app caiu entre
 * mover e anotar. Na prática foi movido.
 */
async function movidoSemAnotacao(ops: FsOps, item: ItemDiario): Promise<boolean> {
  return (await existe(ops, item.de)) === false && (await existe(ops, item.para)) === true
}

/**
 * Devolve cada arquivo movido pela última organização (concluída ou interrompida) ao
 * lugar de origem, sem nunca sobrescrever nada, e remove as pastas que ela criou e que
 * ficaram vazias.
 */
export function desfazer(
  store: DiarioStore,
  onProgresso?: (p: Progresso) => void,
  fsOps?: Partial<FsOps>
): Promise<Relatorio> {
  return comTrava(() => desfazerSemTrava(store, onProgresso, fsOps))
}

async function desfazerSemTrava(
  store: DiarioStore,
  onProgresso?: (p: Progresso) => void,
  fsOps?: Partial<FsOps>
): Promise<Relatorio> {
  const diario = await store.ler()
  if (!diario || diario.estado === 'desfeito') throw new Error('nada-para-desfazer')
  const ops: FsOps = { ...fsPadrao, ...fsOps }

  const aReverter: ItemDiario[] = []
  for (const item of [...diario.itens].reverse()) {
    if (
      item.estado === 'movido' ||
      (item.estado === 'pendente' && (await movidoSemAnotacao(ops, item)))
    )
      aReverter.push(item)
  }

  let movidos = 0
  const pulados: ItemPulado[] = []
  const total = aReverter.length

  for (const [i, item] of aReverter.entries()) {
    const nome = path.basename(item.de)
    let motivo: MotivoPulo | null = null
    const noDestino = await existe(ops, item.para)
    if (typeof noDestino === 'string') motivo = noDestino
    else {
      const naOrigem = await existe(ops, item.de)
      if (typeof naOrigem === 'string') motivo = naOrigem
      else if (!noDestino) {
        // Sem o arquivo no destino mas com ele na origem: um desfazer anterior já o devolveu.
        if (!naOrigem) motivo = 'nao-encontrado'
      } else if (naOrigem) {
        // No Windows o rename substitui um destino existente sem avisar: nunca seguir.
        motivo = 'destino-ocupado'
      } else {
        try {
          await ops.rename(item.para, item.de)
          movidos++
        } catch (e) {
          if (!temCodigo(e)) throw e
          motivo = motivoDoErro(e)
        }
      }
    }
    if (motivo !== null) pulados.push({ nome, motivo })
    onProgresso?.({ feitos: i + 1, total, nome, categoria: classificar(nome) })
  }

  for (const pasta of [...diario.pastasCriadas].reverse()) {
    try {
      await fs.rmdir(pasta) // nunca recursivo: pasta com algo dentro fica onde está
    } catch (e) {
      if (!temCodigo(e)) throw e
    }
  }

  diario.estado = 'desfeito'
  await store.gravar(diario)
  return { movidos, pulados }
}

/** Devolve o diário de uma organização que foi interrompida no meio, se houver. */
export async function verificarInterrupcao(store: DiarioStore): Promise<Diario | null> {
  const diario = await store.ler()
  return diario?.estado === 'em-andamento' ? diario : null
}

/** Aceita o resultado parcial de uma organização interrompida; ela continua desfazível. */
export function manterAssim(store: DiarioStore): Promise<void> {
  return comTrava(async () => {
    const diario = await store.ler()
    if (diario?.estado !== 'em-andamento') return
    for (const item of diario.itens) {
      if (item.estado === 'pendente' && (await movidoSemAnotacao(fsPadrao, item)))
        item.estado = 'movido'
    }
    diario.estado = 'concluido'
    await store.gravar(diario)
  })
}
