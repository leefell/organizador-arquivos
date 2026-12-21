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

function novo(onProgresso?: (p: Progresso) => void): ReturnType<typeof criarHandlers> {
  return criarHandlers({
    store: criarDiarioStore(dirStore),
    lerOcultos: async () => new Set(),
    onProgresso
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
    await expect(novo().organizar()).rejects.toThrow()
  })

  test('organizar duas vezes sem nova previa rejeita', async () => {
    const h = novo()
    await h.previsualizar(pasta)
    await h.organizar()
    await expect(h.organizar()).rejects.toThrow()
  })

  test('pasta proibida', async () => {
    const r = await novo().previsualizar('C:\\')
    expect(r).toEqual({ ok: false, erro: 'pasta-proibida' })
  })

  test('pasta inexistente', async () => {
    const r = await novo().previsualizar(path.join(raiz, 'nada'))
    expect(r).toEqual({ ok: false, erro: 'pasta-inexistente' })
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

