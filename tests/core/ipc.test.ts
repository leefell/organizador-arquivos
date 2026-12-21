import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { Progresso } from '../../src/main/core/types'

const falha = vi.hoisted(() => ({ codigo: null as string | null }))
vi.mock('../../src/main/core/plan', async (orig) => {
  const real = await orig<typeof import('../../src/main/core/plan')>()
  return {
    ...real,
    montarPlano: (...args: Parameters<typeof real.montarPlano>) => {
      if (falha.codigo) throw Object.assign(new Error('falha'), { code: falha.codigo })
      return real.montarPlano(...args)
    }
  }
})

import { criarHandlers } from '../../src/main/handlers'
import { criarDiarioStore } from '../../src/main/core/journal'

let raiz: string
let pasta: string
let dirStore: string

function novo(
  onProgresso?: (p: Progresso) => void,
  pastasProibidas?: string[]
): ReturnType<typeof criarHandlers> {
  return criarHandlers({
    store: criarDiarioStore(dirStore),
    lerOcultos: async () => new Set(),
    onProgresso,
    pastasProibidas
  })
}

beforeEach(async () => {
  falha.codigo = null
  raiz = await fs.mkdtemp(path.join(os.tmpdir(), 'ipc-'))
  pasta = path.join(raiz, 'alvo')
  dirStore = path.join(raiz, 'store')
  await fs.mkdir(pasta)
  await fs.writeFile(path.join(pasta, 'foto.jpg'), 'a')
  await fs.writeFile(path.join(pasta, 'nota.pdf'), 'b')
})

afterEach(async () => {
  await fs.rm(raiz, { recursive: true, force: true })
})

describe('handlers', () => {
  test('previsualizar + organizar move os arquivos e reporta progresso', async () => {
    const progresso: Progresso[] = []
    const h = novo((p) => progresso.push(p))
    const r = await h.previsualizar(pasta)
    expect(r.ok).toBe(true)
    const rel = await h.organizar()
    expect(rel.movidos).toBe(2)
    await expect(fs.stat(path.join(pasta, 'Imagens', 'foto.jpg'))).resolves.toBeTruthy()
    await expect(fs.stat(path.join(pasta, 'Documentos', 'nota.pdf'))).resolves.toBeTruthy()
    expect(progresso.length).toBe(2)
  })

  test('organizar sem previsualizar rejeita', async () => {
    await expect(novo().organizar()).rejects.toThrow('sem-previa')
  })

  test('organizar duas vezes sem nova previa rejeita', async () => {
    const h = novo()
    await h.previsualizar(pasta)
    await h.organizar()
    await expect(h.organizar()).rejects.toThrow('sem-previa')
  })

  test('duas organizar em paralelo: a segunda rejeita e o desfazer continua valendo', async () => {
    const h = novo()
    await h.previsualizar(pasta)
    const [a, b] = await Promise.allSettled([h.organizar(), h.organizar()])
    expect(a.status).toBe('fulfilled')
    expect(b.status).toBe('rejected')
    expect((b as PromiseRejectedResult).reason.message).toBe('sem-previa')
    expect(await h.temDesfazer()).toBe(true)
    await h.desfazer()
    await expect(fs.stat(path.join(pasta, 'foto.jpg'))).resolves.toBeTruthy()
    await expect(fs.stat(path.join(pasta, 'nota.pdf'))).resolves.toBeTruthy()
  })

  test('previsualizar que falha depois de uma boa limpa o plano', async () => {
    const h = novo()
    await h.previsualizar(pasta)
    expect((await h.previsualizar(path.join(raiz, 'nada'))).ok).toBe(false)
    await expect(h.organizar()).rejects.toThrow('sem-previa')
  })

  test('pasta proibida', async () => {
    const r = await novo().previsualizar('C:\\')
    expect(r).toEqual({ ok: false, erro: 'pasta-proibida' })
  })

  test('pasta inexistente', async () => {
    const r = await novo().previsualizar(path.join(raiz, 'nada'))
    expect(r).toEqual({ ok: false, erro: 'pasta-inexistente' })
  })

  test('caminho vazio (algo arrastado que não está no disco) nunca vira a pasta do programa', async () => {
    const h = novo()
    await h.previsualizar(pasta)
    expect(await h.previsualizar('')).toEqual({ ok: false, erro: 'pasta-inexistente' })
    await expect(h.organizar()).rejects.toThrow('sem-previa')
  })

  test('caminho relativo é recusado', async () => {
    expect(await novo().previsualizar('alvo')).toEqual({ ok: false, erro: 'pasta-inexistente' })
    expect(await novo().previsualizar('.')).toEqual({ ok: false, erro: 'pasta-inexistente' })
  })

  test('pasta do programa e pasta de dados do programa são proibidas, com o que há dentro', async () => {
    const instalacao = path.join(raiz, 'Programa')
    const dados = path.join(raiz, 'Dados')
    await fs.mkdir(path.join(instalacao, 'resources'), { recursive: true })
    await fs.mkdir(dados)
    const h = novo(undefined, [instalacao, dados])
    expect(await h.previsualizar(instalacao)).toEqual({ ok: false, erro: 'pasta-proibida' })
    expect(await h.previsualizar(path.join(instalacao, 'resources'))).toEqual({
      ok: false,
      erro: 'pasta-proibida'
    })
    expect(await h.previsualizar(dados.toUpperCase())).toEqual({ ok: false, erro: 'pasta-proibida' })
    expect((await h.previsualizar(pasta)).ok).toBe(true)
  })

  test('um arquivo no lugar de uma pasta é avisado como arquivo', async () => {
    expect(await novo().previsualizar(path.join(pasta, 'foto.jpg'))).toEqual({
      ok: false,
      erro: 'nao-e-pasta'
    })
  })

  test('falha EPERM ao montar o plano vira sem-permissao e nunca rejeita', async () => {
    falha.codigo = 'EPERM'
    expect(await novo().previsualizar(pasta)).toEqual({ ok: false, erro: 'sem-permissao' })
  })

  test('outra falha ao montar o plano vira pasta-inexistente', async () => {
    falha.codigo = 'EIO'
    expect(await novo().previsualizar(pasta)).toEqual({ ok: false, erro: 'pasta-inexistente' })
  })

  test('temDesfazer: falso, verdadeiro após organizar, falso após desfazer', async () => {
    const h = novo()
    expect(await h.temDesfazer()).toBe(false)
    await h.previsualizar(pasta)
    await h.organizar()
    expect(await h.temDesfazer()).toBe(true)
    const rel = await h.desfazer()
    expect(rel.movidos).toBe(2)
    expect(await h.temDesfazer()).toBe(false)
    await expect(fs.stat(path.join(pasta, 'foto.jpg'))).resolves.toBeTruthy()
  })

  test('ultimaOrganizacao: a pasta da última organização desfazível, mesmo depois de reabrir', async () => {
    const h = novo()
    expect(await h.ultimaOrganizacao()).toBeNull()
    await h.previsualizar(pasta)
    await h.organizar()
    expect(await h.ultimaOrganizacao()).toEqual({ pasta })
    // O app fechado e aberto de novo: outros handlers, mesmo diário.
    const reaberto = novo()
    expect(await reaberto.ultimaOrganizacao()).toEqual({ pasta })
    await reaberto.desfazer()
    expect(await reaberto.ultimaOrganizacao()).toBeNull()
  })

  test('ultimaOrganizacao é null com organização interrompida e volta depois de manterAssim', async () => {
    const store = criarDiarioStore(dirStore)
    await store.gravar({
      id: 'y',
      pasta,
      criadoEm: new Date().toISOString(),
      estado: 'em-andamento',
      pastasCriadas: [],
      itens: []
    })
    const h = novo()
    expect(await h.ultimaOrganizacao()).toBeNull()
    await h.manterAssim()
    expect(await h.ultimaOrganizacao()).toEqual({ pasta })
  })

  test('desfazer sem nada rejeita com nada-para-desfazer', async () => {
    await expect(novo().desfazer()).rejects.toThrow('nada-para-desfazer')
  })

  test('verificarInterrupcao e manterAssim com diário em andamento', async () => {
    const store = criarDiarioStore(dirStore)
    await store.gravar({
      id: 'x',
      pasta,
      criadoEm: new Date().toISOString(),
      estado: 'em-andamento',
      pastasCriadas: [],
      itens: [
        { de: path.join(pasta, 'foto.jpg'), para: path.join(pasta, 'Imagens', 'foto.jpg'), estado: 'movido' },
        { de: path.join(pasta, 'nota.pdf'), para: path.join(pasta, 'Documentos', 'nota.pdf'), estado: 'pendente' }
      ]
    })
    const h = novo()
    expect(await h.verificarInterrupcao()).toEqual({ pasta, movidos: 1 })
    expect(await h.temDesfazer()).toBe(false)
    await h.manterAssim()
    expect(await h.verificarInterrupcao()).toBeNull()
    expect(await h.temDesfazer()).toBe(true)
  })

  test('verificarInterrupcao é null sem diário', async () => {
    expect(await novo().verificarInterrupcao()).toBeNull()
  })
})

