import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Diario, ItemDiario } from './types'

export type EventoDiario =
  | { tipo: 'pastaCriada'; pasta: string }
  | { tipo: 'destino'; indice: number; para: string }
  | { tipo: 'estado'; indice: number; estado: ItemDiario['estado'] }

export interface DiarioStore {
  ler(): Promise<Diario | null>
  gravar(d: Diario): Promise<void>
  registrar(e: EventoDiario): Promise<void>
}

function aplicar(d: Diario, e: EventoDiario): void {
  if (e.tipo === 'pastaCriada') {
    if (!d.pastasCriadas.includes(e.pasta)) d.pastasCriadas.push(e.pasta)
    return
  }
  const item = d.itens[e.indice]
  if (!item) return
  if (e.tipo === 'destino') item.para = e.para
  else item.estado = e.estado
}

async function lerTexto(arquivo: string): Promise<string | null> {
  try {
    return await fs.readFile(arquivo, 'utf8')
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/**
 * Diário da última organização: uma base JSON (`ultimo-diario.json`, gravada de forma
 * atômica) mais um log só de acréscimos (`ultimo-diario.log`, uma linha JSON por evento).
 * A primeira linha do log guarda o id do diário a que ele pertence, para que um log
 * antigo nunca seja reaplicado sobre uma base nova.
 */
export function criarDiarioStore(dir: string): DiarioStore {
  const base = path.join(dir, 'ultimo-diario.json')
  const tmp = base + '.tmp'
  const log = path.join(dir, 'ultimo-diario.log')

  return {
    async ler() {
      const texto = await lerTexto(base)
      if (texto === null) return null
      const d = JSON.parse(texto) as Diario
      const linhas = ((await lerTexto(log)) ?? '').split('\n')
      let cabecalho: { id?: unknown }
      try {
        cabecalho = JSON.parse(linhas[0])
      } catch {
        return d
      }
      if (cabecalho.id !== d.id) return d
      for (const linha of linhas.slice(1)) {
        if (!linha) continue
        let e: EventoDiario
        try {
          e = JSON.parse(linha)
        } catch {
          break // última linha cortada por uma queda no meio da escrita
        }
        aplicar(d, e)
      }
      return d
    },

    async gravar(d) {
      await fs.mkdir(dir, { recursive: true })
      await fs.writeFile(tmp, JSON.stringify(d))
      await fs.rename(tmp, base)
      await fs.writeFile(log, JSON.stringify({ id: d.id }) + '\n')
    },

    async registrar(e) {
      await fs.appendFile(log, JSON.stringify(e) + '\n')
    }
  }
}
