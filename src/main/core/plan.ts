import { promises as fs } from 'node:fs'
import path from 'node:path'
import { CATEGORIAS, classificar } from './classify'
import type { GrupoPrevia, Movimento, Plano } from './types'

export function proximoNomeLivre(nome: string, ocupados: Set<string>): string {
  if (!ocupados.has(nome.toLowerCase())) return nome
  const ext = path.extname(nome)
  const base = nome.slice(0, nome.length - ext.length)
  for (let n = 2; ; n++) {
    const candidato = `${base} (${n})${ext}`
    if (!ocupados.has(candidato.toLowerCase())) return candidato
  }
}

export async function montarPlano(pasta: string, arquivos: string[]): Promise<Plano> {
  const entradas = await fs.readdir(pasta, { withFileTypes: true })
  const nomesNaPasta = new Set(entradas.map((e) => e.name.toLowerCase()))
  const pastasExistentes = new Map(
    entradas.filter((e) => e.isDirectory()).map((e) => [e.name.toLowerCase(), e.name])
  )

  const porCategoria = new Map<string, string[]>()
  for (const nome of arquivos) {
    const cat = classificar(nome)
    const lista = porCategoria.get(cat) ?? []
    lista.push(nome)
    porCategoria.set(cat, lista)
  }

  const movimentos: Movimento[] = []
  const grupos: GrupoPrevia[] = []
  const pastasACriar: string[] = []

  for (const categoria of CATEGORIAS) {
    const nomes = porCategoria.get(categoria)
    if (!nomes) continue

    const existente = pastasExistentes.get(categoria.toLowerCase())
    let nomePasta: string
    let ocupados: Set<string>
    if (existente) {
      nomePasta = existente
      const dentro = await fs.readdir(path.join(pasta, existente))
      ocupados = new Set(dentro.map((n) => n.toLowerCase()))
    } else {
      nomePasta = proximoNomeLivre(categoria, nomesNaPasta)
      ocupados = new Set()
      pastasACriar.push(path.join(pasta, nomePasta))
    }

    const destino = path.join(pasta, nomePasta)
    const finais: string[] = []
    for (const nome of nomes) {
      const nomeFinal = proximoNomeLivre(nome, ocupados)
      ocupados.add(nomeFinal.toLowerCase())
      finais.push(nomeFinal)
      movimentos.push({
        nome,
        nomeFinal,
        categoria,
        de: path.join(pasta, nome),
        para: path.join(destino, nomeFinal)
      })
    }
    grupos.push({ categoria, nomePasta, arquivos: finais })
  }

  return { pasta, movimentos, grupos, pastasACriar }
}
