import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { DiarioStore } from './journal'
import { proximoNomeLivre } from './plan'
import { comTrava } from './trava'
import type { Diario, ItemPulado, MotivoPulo, Plano, Progresso, Relatorio } from './types'

export interface FsOps {
  rename(a: string, b: string): Promise<void>
  mkdir(p: string): Promise<void>
  exists(p: string): Promise<boolean>
  /** Se o caminho é um arquivo comum (não pasta). Falha como `fs.stat` se não der para ver. */
  ehArquivo(p: string): Promise<boolean>
}

export const fsPadrao: FsOps = {
  rename: (a, b) => fs.rename(a, b),
  mkdir: async (p) => {
    await fs.mkdir(p)
  },
  exists: async (p) => {
    try {
      await fs.stat(p)
      return true
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false
      throw e
    }
  },
  ehArquivo: async (p) => (await fs.stat(p)).isFile()
}

export function motivoDoErro(e: unknown): MotivoPulo {
  const code = (e as NodeJS.ErrnoException)?.code
  if (code === 'EBUSY') return 'em-uso'
  if (code === 'EPERM' || code === 'EACCES') return 'sem-permissao'
  return 'erro'
}

async function ehPasta(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isDirectory()
  } catch {
    return false
  }
}

/** Erro do sistema (com `code`), que vira motivo de pulo em vez de interromper tudo. */
export const temCodigo = (e: unknown): boolean =>
  typeof (e as NodeJS.ErrnoException)?.code === 'string'

const chave = (p: string): string => path.resolve(p).toLowerCase()

/** Erros do sistema (com `code`) viram motivo de pulo; qualquer outro erro sobe. */
export async function existe(ops: FsOps, p: string): Promise<boolean | MotivoPulo> {
  try {
    return await ops.exists(p)
  } catch (e) {
    if (temCodigo(e)) return motivoDoErro(e)
    throw e
  }
}

/**
 * Aplica o plano mantendo um diário gravado antes de cada passo, para que nenhum
 * arquivo fique sem rastro mesmo se o app cair no meio.
 */
export function executar(
  plano: Plano,
  store: DiarioStore,
  onProgresso?: (p: Progresso) => void,
  fsOps?: Partial<FsOps>
): Promise<Relatorio> {
  return comTrava(() => executarSemTrava(plano, store, onProgresso, fsOps))
}

async function executarSemTrava(
  plano: Plano,
  store: DiarioStore,
  onProgresso?: (p: Progresso) => void,
  fsOps?: Partial<FsOps>
): Promise<Relatorio> {
  // Um diário em andamento é de uma organização interrompida: precisa ser recuperado antes.
  if ((await store.ler())?.estado === 'em-andamento') throw new Error('recuperacao-pendente')

  const ops: FsOps = { ...fsPadrao, ...fsOps }
  const diario: Diario = {
    id: randomUUID(),
    pasta: plano.pasta,
    criadoEm: new Date().toISOString(),
    estado: 'em-andamento',
    pastasCriadas: [],
    itens: plano.movimentos.map((m) => ({ de: m.de, para: m.para, estado: 'pendente' }))
  }
  await store.gravar(diario)

  const pastasFalhas = new Set<string>()
  for (const pasta of plano.pastasACriar) {
    try {
      await ops.mkdir(pasta)
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code
      if (!(code === 'EEXIST' && (await ehPasta(pasta)))) pastasFalhas.add(chave(pasta))
      continue
    }
    diario.pastasCriadas.push(pasta)
    await store.registrar({ tipo: 'pastaCriada', pasta })
  }

  let movidos = 0
  const pulados: ItemPulado[] = []
  const total = plano.movimentos.length

  for (const [indice, m] of plano.movimentos.entries()) {
    const item = diario.itens[indice]
    const pular = async (motivo: MotivoPulo): Promise<void> => {
      item.estado = 'pulado'
      await store.registrar({ tipo: 'estado', indice, estado: 'pulado' })
      pulados.push({ nome: m.nome, motivo })
    }

    if (pastasFalhas.has(chave(path.dirname(m.para)))) {
      await pular('erro')
    } else {
      const origem = await existe(ops, m.de)
      let para = m.para
      let motivo: MotivoPulo | null =
        origem === false ? 'nao-encontrado' : origem === true ? null : origem
      // No Windows o rename substitui um destino existente sem avisar: checar logo antes.
      const ocupado = motivo === null ? await existe(ops, para) : false
      if (typeof ocupado === 'string') motivo = ocupado
      if (ocupado === true) {
        const destino = path.dirname(para)
        try {
          const ocupados = new Set((await fs.readdir(destino)).map((n) => n.toLowerCase()))
          para = path.join(destino, proximoNomeLivre(path.basename(para), ocupados))
        } catch (e) {
          motivo = motivoDoErro(e)
        }
        if (motivo === null) {
          item.para = para
          await store.registrar({ tipo: 'destino', indice, para })
        }
      }
      // Subpastas nunca são movidas: se uma pasta tomou o lugar do arquivo, ele fica de fora.
      if (motivo === null) {
        try {
          if (!(await ops.ehArquivo(m.de))) motivo = 'erro'
        } catch (e) {
          if (!temCodigo(e)) throw e
          const code = (e as NodeJS.ErrnoException).code
          motivo = code === 'ENOENT' ? 'nao-encontrado' : motivoDoErro(e)
        }
      }
      if (motivo === null) {
        try {
          await ops.rename(m.de, para)
        } catch (e) {
          motivo = motivoDoErro(e)
        }
      }
      if (motivo === null) {
        item.estado = 'movido'
        await store.registrar({ tipo: 'estado', indice, estado: 'movido' })
        movidos++
      } else {
        await pular(motivo)
      }
    }

    onProgresso?.({ feitos: indice + 1, total, nome: m.nome, categoria: m.categoria })
  }

  diario.estado = 'concluido'
  await store.gravar(diario)
  return { movidos, pulados }
}
