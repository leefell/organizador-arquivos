import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { montarPlano } from '../../src/main/core/plan'
import { varrer } from '../../src/main/core/scan'
import { criarDiarioStore, type DiarioStore } from '../../src/main/core/journal'
import { executar } from '../../src/main/core/execute'
import { desfazer, manterAssim, verificarInterrupcao } from '../../src/main/core/undo'
import type { Plano, Progresso } from '../../src/main/core/types'

let pasta: string
let dirDiario: string

beforeEach(async () => {
  pasta = await fs.mkdtemp(path.join(os.tmpdir(), 'undo-'))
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

/** Árvore inteira: caminho relativo → conteúdo (pastas aparecem com conteúdo `null`). */
async function arvore(dir = pasta, base = ''): Promise<Record<string, string | null>> {
  const r: Record<string, string | null> = {}
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const rel = path.join(base, e.name)
    if (e.isDirectory()) {
      r[rel] = null
      Object.assign(r, await arvore(path.join(dir, e.name), rel))
    } else {
      r[rel] = await fs.readFile(path.join(dir, e.name), 'utf8')
    }
  }
  return r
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

/** Organização interrompida: o app "cai" ao checar o 2º arquivo (1 movido, 2 pendentes). */
async function organizarInterrompido(store: DiarioStore): Promise<Plano> {
  await criar('a.jpg', 'b.pdf', 'c.mp3')
  const plano = await planejar()
  const segundo = plano.movimentos[1].de
  await expect(
    executar(plano, store, undefined, {
      exists: async (p) => {
        if (p === segundo) throw new Error('queda')
        return existe(p)
      }
    })
  ).rejects.toThrow('queda')
  return plano
}

/** O app cai logo depois de mover o 2º arquivo, antes de anotar no diário que o moveu. */
async function caiAoAnotarSegundo(plano: Plano, store: DiarioStore): Promise<void> {
  const comQueda: DiarioStore = {
    ...store,
    registrar: async (e) => {
      if (e.tipo === 'estado' && e.indice === 1 && e.estado === 'movido') throw new Error('queda')
      await store.registrar(e)
    }
  }
  await expect(executar(plano, comQueda)).rejects.toThrow('queda')
}

describe('desfazer', () => {
  test('organiza e desfaz: árvore idêntica à original, pastas criadas removidas', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3', 'd.xyz', 'Sub/e.jpg')
    const antes = await arvore()
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    expect(await existe(path.join(pasta, 'Imagens'))).toBe(true)

    const progresso: Progresso[] = []
    const rel = await desfazer(store, (p) => progresso.push(p))
    expect(rel).toEqual({ movidos: 4, pulados: [] })
    expect(await arvore()).toEqual(antes)
    expect((await store.ler())?.estado).toBe('desfeito')
    expect(progresso.map((p) => p.feitos)).toEqual([1, 2, 3, 4])
    expect(progresso.every((p) => p.total === 4)).toBe(true)
    expect(progresso.find((p) => p.nome === 'a.jpg')?.categoria).toBe('Imagens')
    expect(progresso.find((p) => p.nome === 'b.pdf')?.categoria).toBe('Documentos')
  })

  test('pasta Imagens que já existia antes continua existindo', async () => {
    await criar('Imagens/velha.png', 'a.jpg', 'b.pdf')
    const antes = await arvore()
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await desfazer(store)
    expect(await arvore()).toEqual(antes)
  })

  test('arquivo novo dentro de Imagens: devolve os outros e mantém Imagens', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await criar('Imagens/novo.png')

    const rel = await desfazer(store)
    expect(rel).toEqual({ movidos: 2, pulados: [] })
    expect(await arvore()).toEqual({
      'a.jpg': 'a.jpg',
      'b.pdf': 'b.pdf',
      Imagens: null,
      [path.join('Imagens', 'novo.png')]: 'Imagens/novo.png'
    })
  })

  test('novo a.jpg na raiz: pula como destino-ocupado e não sobrescreve', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await fs.writeFile(path.join(pasta, 'a.jpg'), 'novo')

    const rel = await desfazer(store)
    expect(rel).toEqual({
      movidos: 1,
      pulados: [{ nome: 'a.jpg', motivo: 'destino-ocupado', ondeEsta: path.join('Imagens', 'a.jpg') }]
    })
    expect(await fs.readFile(path.join(pasta, 'a.jpg'), 'utf8')).toBe('novo')
    expect(await fs.readFile(path.join(pasta, 'Imagens', 'a.jpg'), 'utf8')).toBe('a.jpg')
    expect(await existe(path.join(pasta, 'b.pdf'))).toBe(true)
    expect(await existe(path.join(pasta, 'Documentos'))).toBe(false)
  })

  test('arquivo que sumiu da pasta organizada: pula como nao-encontrado', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    const fora = await fs.mkdtemp(path.join(os.tmpdir(), 'fora-'))
    try {
      await fs.rename(path.join(pasta, 'Imagens', 'a.jpg'), path.join(fora, 'a.jpg'))
      const rel = await desfazer(store)
      expect(rel).toEqual({ movidos: 1, pulados: [{ nome: 'a.jpg', motivo: 'nao-encontrado' }] })
      expect(await arvore()).toEqual({ 'b.pdf': 'b.pdf' })
    } finally {
      await fs.rm(fora, { recursive: true, force: true })
    }
  })

  test('item já devolvido por um desfazer anterior interrompido: não mexe nem relata', async () => {
    await criar('a.jpg', 'b.pdf')
    const antes = await arvore()
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await fs.rename(path.join(pasta, 'Documentos', 'b.pdf'), path.join(pasta, 'b.pdf'))

    const rel = await desfazer(store)
    expect(rel).toEqual({ movidos: 1, pulados: [] })
    expect(await arvore()).toEqual(antes)
  })

  test('erro com código ao checar um arquivo pula só esse; erro sem código sobe', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    const rel = await desfazer(store, undefined, {
      exists: async (p) => {
        if (p === path.join(pasta, 'Imagens', 'a.jpg'))
          throw Object.assign(new Error('x'), { code: 'EBUSY' })
        return existe(p)
      }
    })
    expect(rel).toEqual({ movidos: 1, pulados: [{ nome: 'a.jpg', motivo: 'em-uso' }] })
    expect(await existe(path.join(pasta, 'Imagens', 'a.jpg'))).toBe(true)
    expect(await existe(path.join(pasta, 'b.pdf'))).toBe(true)

    await criar('c.jpg')
    await executar(await planejar(), store)
    await expect(
      desfazer(store, undefined, {
        rename: async () => {
          throw new Error('queda')
        }
      })
    ).rejects.toThrow('queda')
    expect(await existe(path.join(pasta, 'Imagens', 'c.jpg'))).toBe(true)
  })

  test('arquivo em uso ao desfazer: diário fica desfazível e a segunda tentativa o devolve', async () => {
    await criar('a.jpg', 'b.pdf')
    const antes = await arvore()
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    const travado = path.join(pasta, 'Imagens', 'a.jpg')

    const rel = await desfazer(store, undefined, {
      rename: async (a, b) => {
        if (a === travado) throw Object.assign(new Error('x'), { code: 'EBUSY' })
        await fs.rename(a, b)
      }
    })
    expect(rel).toEqual({
      movidos: 1,
      pulados: [{ nome: 'a.jpg', motivo: 'em-uso', ondeEsta: path.join('Imagens', 'a.jpg') }]
    })
    expect((await store.ler())?.estado).toBe('concluido')

    expect(await desfazer(store)).toEqual({ movidos: 1, pulados: [] })
    expect((await store.ler())?.estado).toBe('desfeito')
    expect(await arvore()).toEqual(antes)
  })

  test('só destino-ocupado ou nao-encontrado: diário termina desfeito', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await fs.writeFile(path.join(pasta, 'a.jpg'), 'novo')
    expect((await desfazer(store)).pulados).toEqual([
      { nome: 'a.jpg', motivo: 'destino-ocupado', ondeEsta: path.join('Imagens', 'a.jpg') }
    ])
    expect((await store.ler())?.estado).toBe('desfeito')
  })

  test('pulado que continua na pasta organizada diz onde está, com o nome que recebeu', async () => {
    await criar('Imagens/foto.jpg', 'foto.jpg')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    expect(await existe(path.join(pasta, 'Imagens', 'foto (2).jpg'))).toBe(true)
    await fs.writeFile(path.join(pasta, 'foto.jpg'), 'novo')

    const rel = await desfazer(store)
    expect(rel.pulados).toEqual([
      { nome: 'foto.jpg', motivo: 'destino-ocupado', ondeEsta: path.join('Imagens', 'foto (2).jpg') }
    ])
  })

  test('pulado que não está mais na pasta organizada não diz onde está', async () => {
    await criar('a.jpg')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await fs.rm(path.join(pasta, 'Imagens', 'a.jpg'))
    expect((await desfazer(store)).pulados).toEqual([{ nome: 'a.jpg', motivo: 'nao-encontrado' }])
  })

  test('desfazer duas vezes: a segunda rejeita com nada-para-desfazer', async () => {
    await criar('a.jpg')
    const store = criarDiarioStore(dirDiario)
    await executar(await planejar(), store)
    await desfazer(store)
    await expect(desfazer(store)).rejects.toThrow('nada-para-desfazer')
  })

  test('sem diário: rejeita com nada-para-desfazer', async () => {
    await expect(desfazer(criarDiarioStore(dirDiario))).rejects.toThrow('nada-para-desfazer')
  })

  test('desfazer enquanto uma organização roda: recusado', async () => {
    await criar('a.jpg', 'b.pdf')
    const store = criarDiarioStore(dirDiario)
    const organizando = executar(await planejar(), store)
    await expect(desfazer(store)).rejects.toThrow('organizacao-em-andamento')
    await expect(manterAssim(store)).rejects.toThrow('organizacao-em-andamento')
    expect((await organizando).movidos).toBe(2)
    expect((await store.ler())?.estado).toBe('concluido')
  })
})

describe('recuperação de interrupção', () => {
  test('verificarInterrupcao: null sem diário e com diário concluído', async () => {
    const store = criarDiarioStore(dirDiario)
    expect(await verificarInterrupcao(store)).toBeNull()
    await criar('a.jpg')
    await executar(await planejar(), store)
    expect(await verificarInterrupcao(store)).toBeNull()
  })

  test('diário em-andamento: verificarInterrupcao devolve; desfazer devolve só os movidos', async () => {
    const store = criarDiarioStore(dirDiario)
    await organizarInterrompido(store)

    const d = await verificarInterrupcao(store)
    expect(d?.estado).toBe('em-andamento')
    expect(d?.itens.map((i) => i.estado)).toEqual(['movido', 'pendente', 'pendente'])

    const rel = await desfazer(store)
    expect(rel).toEqual({ movidos: 1, pulados: [] })
    expect(await arvore()).toEqual({ 'a.jpg': 'a.jpg', 'b.pdf': 'b.pdf', 'c.mp3': 'c.mp3' })
    expect((await store.ler())?.estado).toBe('desfeito')
    expect(await verificarInterrupcao(store)).toBeNull()
  })

  test('queda entre mover e anotar: desfazer devolve também esse arquivo', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const antes = await arvore()
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    await caiAoAnotarSegundo(plano, store)
    expect((await store.ler())?.itens.map((i) => i.estado)).toEqual([
      'movido',
      'pendente',
      'pendente'
    ])

    const rel = await desfazer(store)
    expect(rel).toEqual({ movidos: 2, pulados: [] })
    expect(await arvore()).toEqual(antes)
  })

  test('item movido sem anotação com erro ao checar o destino: relatado, não some calado', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    await caiAoAnotarSegundo(plano, store)
    const travado = plano.movimentos[1].para

    const rel = await desfazer(store, undefined, {
      exists: async (p) => {
        if (p === travado) throw Object.assign(new Error('x'), { code: 'EBUSY' })
        return existe(p)
      }
    })
    expect(rel).toEqual({
      movidos: 1,
      pulados: [{ nome: path.basename(plano.movimentos[1].de), motivo: 'em-uso' }]
    })
    expect(await existe(travado)).toBe(true)
    expect((await store.ler())?.estado).toBe('concluido')
  })

  test('manterAssim: marca concluido, acerta o item movido sem anotação e libera nova organização', async () => {
    await criar('a.jpg', 'b.pdf', 'c.mp3')
    const plano = await planejar()
    const store = criarDiarioStore(dirDiario)
    await caiAoAnotarSegundo(plano, store)

    await manterAssim(store)
    const d = await store.ler()
    expect(d?.estado).toBe('concluido')
    expect(d?.itens.map((i) => i.estado)).toEqual(['movido', 'movido', 'pendente'])
    expect(await verificarInterrupcao(store)).toBeNull()

    const rel = await executar(await planejar(), store)
    expect(rel).toEqual({ movidos: 1, pulados: [] })
    expect(await existe(path.join(pasta, 'Áudios', 'c.mp3'))).toBe(true)
  })

  test('manterAssim e depois desfazer: devolve os movidos normalmente', async () => {
    const store = criarDiarioStore(dirDiario)
    await organizarInterrompido(store)
    await manterAssim(store)
    expect((await store.ler())?.estado).toBe('concluido')
    expect(await desfazer(store)).toEqual({ movidos: 1, pulados: [] })
    expect(await arvore()).toEqual({ 'a.jpg': 'a.jpg', 'b.pdf': 'b.pdf', 'c.mp3': 'c.mp3' })
  })

  test('manterAssim sem diário em andamento não faz nada', async () => {
    const store = criarDiarioStore(dirDiario)
    await manterAssim(store)
    expect(await store.ler()).toBeNull()
    await criar('a.jpg')
    await executar(await planejar(), store)
    await desfazer(store)
    await manterAssim(store)
    expect((await store.ler())?.estado).toBe('desfeito')
  })
})
