import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { lerNomesOcultos } from '../../src/main/core/hidden'
import { validarPasta, varrer } from '../../src/main/core/scan'

let dir: string

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'scan-'))
})

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true })
})

async function popular(): Promise<void> {
  for (const n of ['a.jpg', 'b.pdf', 'desktop.ini', '.oculto', 'filme.mp4.crdownload']) {
    await fs.writeFile(path.join(dir, n), 'x')
  }
  await fs.mkdir(path.join(dir, 'sub'))
}

describe('varrer', () => {
  test('lista só arquivos do primeiro nível, filtrados', async () => {
    await popular()
    expect(await varrer(dir, async () => new Set())).toEqual(['a.jpg', 'b.pdf'])
  })

  test('ignora nomes devolvidos como ocultos', async () => {
    await popular()
    expect(await varrer(dir, async () => new Set(['b.pdf']))).toEqual(['a.jpg'])
  })

  test('continua funcionando se lerOcultos falhar', async () => {
    await popular()
    expect(await varrer(dir, () => Promise.reject(new Error('falhou')))).toEqual(['a.jpg', 'b.pdf'])
  })
})

describe('ordenação', () => {
  test('ordena sem diferenciar maiúsculas', async () => {
    for (const n of ['B.pdf', 'a.jpg', 'C.txt']) await fs.writeFile(path.join(dir, n), 'x')
    expect(await varrer(dir, async () => new Set())).toEqual(['a.jpg', 'B.pdf', 'C.txt'])
  })
})

describe('validarPasta', () => {
  test('raiz do disco é proibida', async () => {
    expect(await validarPasta('C:\\')).toBe('pasta-proibida')
  })

  test('pasta do sistema é proibida', async () => {
    expect(await validarPasta(process.env.SystemRoot + '\\System32')).toBe('pasta-proibida')
  })

  test('raiz com barras normais também é proibida', async () => {
    expect(await validarPasta('C:/')).toBe('pasta-proibida')
  })

  test('pasta inexistente dentro de pasta do sistema continua proibida', async () => {
    expect(await validarPasta(path.join(process.env.SystemRoot!, 'nao-existe-xyz'))).toBe('pasta-proibida')
  })

  test('pasta com nome começando por dois pontos dentro de pasta do sistema é proibida', async () => {
    expect(await validarPasta(path.join(process.env.SystemRoot!, '..foo'))).toBe('pasta-proibida')
  })

  test('pasta inexistente', async () => {
    expect(await validarPasta(path.join(dir, 'nao-existe'))).toBe('pasta-inexistente')
  })

  test('pasta comum é aceita', async () => {
    expect(await validarPasta(dir)).toBeNull()
  })
})

describe('lerNomesOcultos', () => {
  test.runIf(process.platform === 'win32')('detecta arquivo marcado como oculto', async () => {
    const arq = path.join(dir, 'Escondido.TXT')
    await fs.writeFile(arq, 'x')
    execFileSync('attrib', ['+h', arq])
    try {
      expect((await lerNomesOcultos(dir)).has('escondido.txt')).toBe(true)
    } finally {
      execFileSync('attrib', ['-h', arq])
    }
  })

  test.runIf(process.platform === 'win32')('pasta com aspas tipográficas no nome', async () => {
    const sub = path.join(dir, 'Maria’s ‘pasta’')
    await fs.mkdir(sub)
    const arq = path.join(sub, 'Oculto.txt')
    await fs.writeFile(arq, 'x')
    execFileSync('attrib', ['+h', arq])
    try {
      expect((await lerNomesOcultos(sub)).has('oculto.txt')).toBe(true)
    } finally {
      execFileSync('attrib', ['-h', arq])
    }
  })
})
