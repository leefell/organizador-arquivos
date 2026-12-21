import { describe, expect, it } from 'vitest'
import { deveAnimar } from '../../src/renderer/src/motion/amostra'

function quantos(total: number, limite?: number): boolean[] {
  return Array.from({ length: total }, (_, i) => deveAnimar(i, total, limite))
}

describe('deveAnimar', () => {
  it('anima todos quando o total cabe no limite', () => {
    expect(quantos(10).every(Boolean)).toBe(true)
    expect(quantos(60).every(Boolean)).toBe(true)
  })

  it('com 5000 arquivos anima exatamente 60, começando pelo primeiro', () => {
    const r = quantos(5000)
    expect(r.filter(Boolean)).toHaveLength(60)
    expect(r[0]).toBe(true)
  })

  it('distribui a amostra uniformemente', () => {
    const indices = quantos(5000)
      .map((v, i) => (v ? i : -1))
      .filter((i) => i >= 0)
    const passos = indices.slice(1).map((v, i) => v - indices[i])
    expect(Math.min(...passos)).toBeGreaterThanOrEqual(83)
    expect(Math.max(...passos)).toBeLessThanOrEqual(84)
  })

  it('respeita um limite diferente e totais logo acima do limite', () => {
    expect(quantos(61).filter(Boolean)).toHaveLength(60)
    expect(quantos(1000, 10).filter(Boolean)).toHaveLength(10)
  })
})
