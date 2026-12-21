import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { montarPlano, proximoNomeLivre } from '../../src/main/core/plan'
import { varrer } from '../../src/main/core/scan'

let pasta: string

beforeEach(async () => {
  pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'plano-'))
})
afterEach(async () => {
  await fs.rm(pasta, { recursive: true, force: true })
})

async function criar(...nomes: string[]): Promise<void> {
  for (const n of nomes) {
    await fs.mkdir(path.dirname(path.join(pasta, n)), { recursive: true })
    await fs.writeFile(path.join(pasta, n), '')
  }
}

describe('proximoNomeLivre', () => {
  test('devolve o próprio nome se livre', () => {
    expect(proximoNomeLivre('foto.jpg', new Set())).toBe('foto.jpg')
  })
  test('menor número livre', () => {
    expect(proximoNomeLivre('foto.jpg', new Set(['foto.jpg', 'foto (2).jpg']))).toBe('foto (3).jpg')
  })
  test('sem extensão', () => {
    expect(proximoNomeLivre('Imagens', new Set(['imagens']))).toBe('Imagens (2)')
  })
  test('usa a última extensão', () => {
    expect(proximoNomeLivre('a.tar.gz', new Set(['a.tar.gz']))).toBe('a.tar (2).gz')
  })
})

describe('montarPlano', () => {
  test('dois arquivos, duas pastas a criar', async () => {
    await criar('a.jpg', 'b.pdf')
    const plano = await montarPlano(pasta, ['a.jpg', 'b.pdf'])
    expect(plano.movimentos).toHaveLength(2)
    expect(plano.movimentos[0].para).toBe(path.join(pasta, 'Imagens', 'a.jpg'))
    expect(plano.movimentos[0].de).toBe(path.join(pasta, 'a.jpg'))
    expect(plano.pastasACriar).toEqual([
      path.join(pasta, 'Imagens'),
      path.join(pasta, 'Documentos')
    ])
    expect(plano.grupos.map((g) => g.categoria)).toEqual(['Imagens', 'Documentos'])
  })

  test('não altera o disco', async () => {
    await criar('a.jpg')
    await montarPlano(pasta, ['a.jpg'])
    expect(await fs.readdir(pasta)).toEqual(['a.jpg'])
  })

  test('pasta de categoria existente é reutilizada e conflito vira (2)', async () => {
    await criar('Imagens/a.jpg', 'a.jpg')
    const plano = await montarPlano(pasta, ['a.jpg'])
    expect(plano.movimentos[0].nomeFinal).toBe('a (2).jpg')
    expect(plano.pastasACriar).not.toContain(path.join(pasta, 'Imagens'))
    expect(plano.pastasACriar).toEqual([])
  })

  test('pasta existente com outra caixa usa o nome real em disco', async () => {
    await criar('imagens/x.png', 'a.jpg')
    const plano = await montarPlano(pasta, ['a.jpg'])
    expect(plano.movimentos[0].para).toBe(path.join(pasta, 'imagens', 'a.jpg'))
    expect(plano.grupos[0].nomePasta).toBe('imagens')
    expect(plano.pastasACriar).toEqual([])
  })

  test('arquivo chamado Imagens ocupa o nome da pasta', async () => {
    await criar('Imagens', 'x.png')
    const plano = await montarPlano(pasta, ['Imagens', 'x.png'])
    const x = plano.movimentos.find((m) => m.nome === 'x.png')!
    const f = plano.movimentos.find((m) => m.nome === 'Imagens')!
    expect(x.para).toBe(path.join(pasta, 'Imagens (2)', 'x.png'))
    expect(f.para).toBe(path.join(pasta, 'Outros', 'Imagens'))
    expect(plano.pastasACriar).toContain(path.join(pasta, 'Imagens (2)'))
    expect(plano.grupos.find((g) => g.categoria === 'Imagens')!.nomePasta).toBe('Imagens (2)')
  })

  test('nomes iguais sem diferenciar maiúsculas', async () => {
    await criar('Foto.JPG')
    const plano = await montarPlano(pasta, ['Foto.JPG', 'foto.jpg'])
    expect(plano.movimentos.map((m) => m.nomeFinal)).toEqual(['Foto.JPG', 'foto (2).jpg'])
    expect(plano.grupos[0].arquivos).toEqual(['Foto.JPG', 'foto (2).jpg'])
  })

  test('5.000 arquivos em menos de 2 s', async () => {
    const exts = ['jpg', 'pdf', 'xlsx', 'mp4', 'zip', 'exe', 'ts', 'mp3', 'xyz', 'pptx']
    await Promise.all(
      Array.from({ length: 5000 }, (_, i) =>
        fs.writeFile(path.join(pasta, `f${i}.${exts[i % exts.length]}`), '')
      )
    )
    const t = performance.now()
    const arquivos = await varrer(pasta, async () => new Set())
    const plano = await montarPlano(pasta, arquivos)
    expect(performance.now() - t).toBeLessThan(2000)
    expect(plano.movimentos).toHaveLength(5000)
  })
})
