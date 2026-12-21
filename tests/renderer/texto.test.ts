import { describe, expect, it } from 'vitest'
import { contar } from '../../src/renderer/src/texto'

describe('contar', () => {
  it('usa singular só para 1', () => {
    expect(contar(1, 'arquivo', 'arquivos')).toBe('arquivo')
    expect(contar(0, 'arquivo', 'arquivos')).toBe('arquivos')
    expect(contar(2, 'arquivo', 'arquivos')).toBe('arquivos')
  })
})
