import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { ErroPasta } from './types'
import { lerNomesOcultos, type LerOcultos } from './hidden'

const EXT_IGNORADAS = ['.crdownload', '.part', '.tmp', '.partial', '.download']
const NOMES_IGNORADOS = ['desktop.ini', 'thumbs.db']

function norm(p: string): string {
  return path.resolve(p).toLowerCase()
}

function dentroDe(pasta: string, base: string): boolean {
  const rel = path.relative(base, pasta)
  // `..foo` é uma pasta de dentro; só `..` (ou `..\…`) sai da base. Outro disco vira caminho absoluto.
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel))
}

function pastasProibidas(): string[] {
  const e = process.env
  return [e.SystemRoot, e.ProgramFiles, e['ProgramFiles(x86)'], e.ProgramData]
    .filter((v): v is string => !!v)
    .map(norm)
}

/**
 * `proibidasExtras`: pastas que também não podem ser organizadas, nem nada dentro delas
 * (a pasta do próprio programa e a dos seus dados).
 */
export async function validarPasta(
  pasta: string,
  proibidasExtras: readonly string[] = []
): Promise<ErroPasta | null> {
  // Só caminho completo: um vazio ou relativo seria lido a partir da pasta do programa.
  if (!pasta || !path.isAbsolute(pasta)) return 'pasta-inexistente'
  const abs = path.resolve(pasta)
  if (path.parse(abs).root === abs) return 'pasta-proibida'
  const baixa = norm(pasta)
  const proibidas = [...pastasProibidas(), ...proibidasExtras.map(norm)]
  if (proibidas.some((p) => dentroDe(baixa, p))) return 'pasta-proibida'
  try {
    const st = await fs.stat(abs)
    if (!st.isDirectory()) return st.isFile() ? 'nao-e-pasta' : 'pasta-inexistente'
  } catch {
    return 'pasta-inexistente'
  }
  try {
    await fs.readdir(abs)
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    if (code === 'EPERM' || code === 'EACCES') return 'sem-permissao'
    return 'pasta-inexistente'
  }
  return null
}

export async function varrer(pasta: string, lerOcultos: LerOcultos = lerNomesOcultos): Promise<string[]> {
  const entradas = await fs.readdir(pasta, { withFileTypes: true })
  let ocultos = new Set<string>()
  try {
    ocultos = await lerOcultos(pasta)
  } catch {
    ocultos = new Set()
  }
  return entradas
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .filter((nome) => {
      const baixo = nome.toLowerCase()
      return (
        !ocultos.has(baixo) &&
        !NOMES_IGNORADOS.includes(baixo) &&
        !nome.startsWith('.') &&
        !EXT_IGNORADAS.includes(path.extname(baixo))
      )
    })
    .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
}
