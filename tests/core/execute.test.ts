import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { montarPlano } from '../../src/main/core/plan'
import { varrer } from '../../src/main/core/scan'
import { criarDiarioStore } from '../../src/main/core/journal'
import { executar } from '../../src/main/core/execute'
import type { Diario, Plano, Progresso } from '../../src/main/core/types'

let pasta: string
let dirDiario: string

beforeEach(async () => {
  pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'exec-'))
  dirDiario = await fs.mkdtemp(path.join(os.tmpdir(), 'diario-'))
})
afterEach(async () => {
  await fs.rm(pasta, { recursive: true, force: true })
  await fs.rm(dirDiario, { recursive: true, force: true })
})

async function criar(...nomes: string[]): Promise<void> {
  for (const n of nomes) {
    await fs.mkdir(path.dirname(path.join(pasta, n)), { recursive: true })
    await fs.writeFile(path.join(pasta, n), n)
  }
}

async function contarArquivos(dir: string): Promise<number> {
  let total = 0
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    total += e.isDirectory() ? await contarArquivos(path.join(dir, e.name)) : 1
  }
  return total
}

async function planejar(): Promise<Plano> {
  return montarPlano(pasta, await varrer(pasta, async () => new Set()))
}

async function existe(p: string): Promise<boolean> {
  return fs.stat(p).then(
    () => true,
    () => false
  )
}

describe('criarDiarioStore', () => {
  test('sem diário gravado, ler devolve null', async () => {
    expect(await criarDiarioStore(dirDiario).ler()).toBeNull()
  })

  test('gravar + registrar + ler reproduz os eventos; gravar limpa o log', async () => {
    const store = criarDiarioStore(dirDiario)
    const base: Diario = {
      id: 'x',
      pasta,
      criadoEm: new Date().toISOString(),
      estado: 'em-andamento',
      pastasCriadas: [],
      itens: [
        { de: 'a', para: 'b', estado: 'pendente' },
        { de: 'c', para: 'd', estado: 'pendente' }
      ]
    }
    await store.gravar(base)
    await store.registrar({ tipo: 'pastaCriada', pasta: 'P' })
    await store.registrar({ tipo: 'destino', indice: 1, para: 'd (2)' })
    await store.registrar({ tipo: 'estado', indice: 1, estado: 'movido' })
    const lido = await store.ler()
    expect(lido?.pastasCriadas).toEqual(['P'])
    expect(lido?.itens[1]).toEqual({ de: 'c', para: 'd (2)', estado: 'movido' })
    expect(lido?.itens[0].estado).toBe('pendente')

    await store.gravar({ ...base, id: 'y' })
    const novo = await store.ler()
    expect(novo?.id).toBe('y')
    expect(novo?.pastasCriadas).toEqual([])
    expect(novo?.itens[1].estado).toBe('pendente')
    expect(await fs.readdir(dirDiario)).not.toContain('ultimo-diario.json.tmp')
  })

  test('ignora uma última linha do log cortada pela metade', async () => {
    const store = criarDiarioStore(dirDiario)
    await store.gravar({
      id: 'x',
      pasta,
      criadoEm: new Date().toISOString(),
      estado: 'em-andamento',
      pastasCriadas: [],
      itens: [{ de: 'a', para: 'b', estado: 'pendente' }]
    })
    await store.registrar({ tipo: 'estado', indice: 0, estado: 'movido' })
    await fs.appendFile(path.join(dirDiario, 'ultimo-diario.log'), '{"tipo":"est')
    expect((await store.ler())?.itens[0].estado).toBe('movido')
  })
})

describe('executar', () => {
  test('move 3 arquivos e grava diário concluído', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    const rel = await executar(plano, store)

    expect(rel).toEqual({ movidos: 3, pulados: [] })
    expect(await existe(path.join(pasta, 'Imagens', 'a.jpg'))).toBe(true)
    expect(await existe(path.join(pasta, 'Documentos', 'b.pdf'))).toBe(true)
    expect(await existe(path.join(pasta, 'Áudios', 'c.mp3'))).toBe(true)
    expect(await existe(path.join(pasta, 'a.jpg'))).toBe(false)

    const d = await store.ler()
    expect(d?.estado).toBe('concluido')
    expect(d?.itens).toHaveLength(3)
    expect(d?.itens.every((i) => i.estado === 'movido')).toBe(true)
    expect(d?.pastasCriadas).toHaveLength(3)
    expect(d?.pasta).toBe(pasta)
    expect(Number.isNaN(Date.parse(d!.criadoEm))).toBe(false)
    expect(await contarArquivos(pasta)).toBe(antes)
    // diário nunca fica na pasta do usuário
    expect(await fs.readdir(pasta)).not.toContain('ultimo-diario.json')
  })

  test('pasta posta no lugar do arquivo depois da prévia nunca é movida', async () => {
    await criar('a.jpg', 'b.pdf')
    const plano = await planejar()
    await fs.rm(path.join(pasta, 'a.jpg'))
    await criar('a.jpg/dentro.txt')

    const rel = await executar(plano, criarDiarioStore(dirDiario))
    expect(rel).toEqual({ movidos: 1, pulados: [{ nome: 'a.jpg', motivo: 'erro' }] })
    expect(await existe(path.join(pasta, 'a.jpg', 'dentro.txt'))).toBe(true)
    expect(await existe(path.join(pasta, 'Imagens', 'a.jpg'))).toBe(false)
    expect(await existe(path.join(pasta, 'Documentos', 'b.pdf'))).toBe(true)
  })

  test('onProgresso chamado para cada item com feitos 1, 2, 3', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const plano = await planejar()
    const chamadas: Progresso[] = []
    await executar(plano, criarDiarioStore(dirDiario), (p) => chamadas.push(p))
    expect(chamadas.map((c) => c.feitos)).toEqual([1, 2, 3])
    expect(chamadas.every((c) => c.total === 3)).toBe(true)
    expect(chamadas.map((c) => c.nome)).toEqual(plano.movimentos.map((m) => m.nome))
    expect(chamadas.map((c) => c.categoria)).toEqual(plano.movimentos.map((m) => m.categoria))
  })

  test('arquivo em uso (EBUSY) é pulado e fica na origem', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const chamadas: Progresso[] = []
    const store = criarDiarioStore(dirDiario)
    const rel = await executar(plano, store, (p) => chamadas.push(p), {
      rename: async (a, b) => {
        if (path.basename(a) === 'b.pdf') throw Object.assign(new Error('busy'), { code: 'EBUSY' })
        await fs.rename(a, b)
      }
    })
    expect(rel).toEqual({ movidos: 2, pulados: [{ nome: 'b.pdf', motivo: 'em-uso' }] })
    expect(await existe(path.join(pasta, 'b.pdf'))).toBe(true)
    expect(chamadas.map((c) => c.feitos)).toEqual([1, 2, 3])
    const d = await store.ler()
    expect(d?.itens.find((i) => i.de.endsWith('b.pdf'))?.estado).toBe('pulado')
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test.each([
    ['EPERM', 'sem-permissao'],
    ['EACCES', 'sem-permissao'],
    ['EIO', 'erro']
  ])('erro %s no rename vira %s', async (code, motivo) => {
    await criar('a.jpg')
    const plano = await planejar()
    const rel = await executar(plano, criarDiarioStore(dirDiario), undefined, {
      rename: async () => {
        throw Object.assign(new Error('x'), { code })
      }
    })
    expect(rel).toEqual({ movidos: 0, pulados: [{ nome: 'a.jpg', motivo }] })
    expect(await existe(path.join(pasta, 'a.jpg'))).toBe(true)
  })

  test('arquivo apagado depois do plano vira nao-encontrado', async () => {
    await criar('a.jpg', 'b.pdf')
    const plano = await planejar()
    await fs.rm(path.join(pasta, 'a.jpg'))
    const antes = await contarArquivos(pasta)
    const rel = await executar(plano, criarDiarioStore(dirDiario))
    expect(rel).toEqual({ movidos: 1, pulados: [{ nome: 'a.jpg', motivo: 'nao-encontrado' }] })
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test('destino ocupado depois do plano vira "c (2).png", nada sobrescrito', async () => {
    await criar('c.png')
    const plano = await planejar()
    await fs.mkdir(path.join(pasta, 'Imagens'))
    await fs.writeFile(path.join(pasta, 'Imagens', 'C.PNG'), 'intruso')
    const antes = await contarArquivos(pasta)
    const store = criarDiarioStore(dirDiario)
    const rel = await executar(plano, store)

    expect(rel).toEqual({ movidos: 1, pulados: [] })
    expect(await fs.readFile(path.join(pasta, 'Imagens', 'C.PNG'), 'utf8')).toBe('intruso')
    expect(await fs.readFile(path.join(pasta, 'Imagens', 'c (2).png'), 'utf8')).toBe('c.png')
    const d = await store.ler()
    expect(d?.itens[0].para).toBe(path.join(pasta, 'Imagens', 'c (2).png'))
    // a pasta já existia quando o mkdir rodou: não é marcada como criada
    expect(d?.pastasCriadas).toEqual([])
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test('destino atualizado no diário antes do rename', async () => {
    await criar('c.png')
    const plano = await planejar()
    await fs.mkdir(path.join(pasta, 'Imagens'))
    await fs.writeFile(path.join(pasta, 'Imagens', 'c.png'), 'intruso')
    const store = criarDiarioStore(dirDiario)
    let paraNoDiario: string | undefined
    await executar(plano, store, undefined, {
      rename: async (a, b) => {
        paraNoDiario = (await store.ler())?.itens[0].para
        await fs.rename(a, b)
      }
    })
    expect(paraNoDiario).toBe(path.join(pasta, 'Imagens', 'c (2).png'))
  })

  test('falha ao criar a pasta pula os arquivos dela como erro', async () => {
    await criar('a.jpg', 'b.pdf')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    const chamadas: Progresso[] = []
    const rel = await executar(plano, store, (p) => chamadas.push(p), {
      mkdir: async (p) => {
        if (path.basename(p) === 'Imagens') throw Object.assign(new Error('x'), { code: 'EPERM' })
        await fs.mkdir(p)
      }
    })
    expect(rel).toEqual({ movidos: 1, pulados: [{ nome: 'a.jpg', motivo: 'erro' }] })
    expect(chamadas.map((c) => c.feitos)).toEqual([1, 2])
    const d = await store.ler()
    expect(d?.pastasCriadas).toEqual([path.join(pasta, 'Documentos')])
    expect(await existe(path.join(pasta, 'a.jpg'))).toBe(true)
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test('interrupção: diário fica em-andamento com 1 movido e o resto pendente', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    const segundo = plano.movimentos[1].de
    await expect(
      executar(plano, store, undefined, {
        exists: async (p) => {
          if (p === segundo) throw new Error('queda')
          return fs.stat(p).then(
            () => true,
            () => false
          )
        }
      })
    ).rejects.toThrow('queda')

    const d = await criarDiarioStore(dirDiario).ler()
    expect(d?.estado).toBe('em-andamento')
    expect(d?.itens.map((i) => i.estado)).toEqual(['movido', 'pendente', 'pendente'])
    expect(d?.pastasCriadas).toHaveLength(3)
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test('erro com código ao checar um arquivo pula só esse arquivo', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const rel = await executar(plano, criarDiarioStore(dirDiario), undefined, {
      exists: async (p) => {
        if (path.basename(p) === 'b.pdf') throw Object.assign(new Error('x'), { code: 'EPERM' })
        return existe(p)
      }
    })
    expect(rel).toEqual({ movidos: 2, pulados: [{ nome: 'b.pdf', motivo: 'sem-permissao' }] })
    expect(await existe(path.join(pasta, 'b.pdf'))).toBe(true)
    expect(await existe(path.join(pasta, 'Imagens', 'a.jpg'))).toBe(true)
    expect(await contarArquivos(pasta)).toBe(antes)
  })

  test('duas organizações ao mesmo tempo: a segunda é recusada', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await contarArquivos(pasta)
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    let renames = 0
    const primeira = executar(plano, store, undefined, {
      rename: async (a, b) => {
        renames++
        await fs.rename(a, b)
      }
    })
    const outroDir = await fs.mkdtemp(path.join(os.tmpdir(), 'diario-'))
    try {
      await expect(executar(plano, store)).rejects.toThrow('organizacao-em-andamento')
      await expect(executar(plano, criarDiarioStore(outroDir))).rejects.toThrow(
        'organizacao-em-andamento'
      )
      expect(await fs.readdir(outroDir)).toEqual([])
    } finally {
      await fs.rm(outroDir, { recursive: true, force: true })
    }

    expect(await primeira).toEqual({ movidos: 3, pulados: [] })
    expect(renames).toBe(3)
    const d = await store.ler()
    expect(d?.estado).toBe('concluido')
    expect(d?.itens.map((i) => i.estado)).toEqual(['movido', 'movido', 'movido'])
    expect(await contarArquivos(pasta)).toBe(antes)
    // depois de terminar, a trava é liberada
    await criar('d.jpg')
    expect((await executar(await planejar(), store)).movidos).toBe(1)
  })

  test('diário em andamento de antes: recusa sem mexer em nada', async () => {
    await criar('a.jpg', 'b.pdf')
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    const pendente: Diario = {
      id: 'antigo',
      pasta,
      criadoEm: new Date().toISOString(),
      estado: 'em-andamento',
      pastasCriadas: [],
      itens: [{ de: 'x', para: 'y', estado: 'pendente' }]
    }
    await store.gravar(pendente)
    await store.registrar({ tipo: 'estado', indice: 0, estado: 'movido' })
    const arquivosDiario = async (): Promise<string[]> =>
      Promise.all(
        (await fs.readdir(dirDiario))
          .sort()
          .map((n) => fs.readFile(path.join(dirDiario, n), 'utf8'))
      )
    const diarioAntes = await arquivosDiario()
    const pastaAntes = (await fs.readdir(pasta)).sort()

    await expect(executar(plano, store)).rejects.toThrow('recuperacao-pendente')
    expect((await fs.readdir(pasta)).sort()).toEqual(pastaAntes)
    expect(await arquivosDiario()).toEqual(diarioAntes)
    expect((await store.ler())?.id).toBe('antigo')
  })

  test('nome com acento e emoji vai para Documentos', async () => {
    await criar('relatório final 😀.pdf')
    const plano = await planejar()
    const rel = await executar(plano, criarDiarioStore(dirDiario))
    expect(rel.movidos).toBe(1)
    expect(await existe(path.join(pasta, 'Documentos', 'relatório final 😀.pdf'))).toBe(true)
  })

  test('2.000 arquivos em menos de 5 s', { timeout: 30_000 }, async () => {
    for (let i = 0; i < 2000; i++) await fs.writeFile(path.join(pasta, `f${i}.txt`), '')
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    const t0 = performance.now()
    const rel = await executar(plano, store)
    const ms = performance.now() - t0
    expect(rel.movidos).toBe(2000)
    expect(ms).toBeLessThan(5000)
    expect(await contarArquivos(pasta)).toBe(2000)
    const d = await store.ler()
    expect(d?.estado).toBe('concluido')
  })
})
