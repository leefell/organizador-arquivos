import { describe, expect, it } from 'vitest'
import type { Plano, Relatorio } from '../../src/main/core/types'
import { proximaExibida } from '../../src/renderer/src/motion/exibicao'
import type { Tela } from '../../src/renderer/src/state'

const plano: Plano = { pasta: 'C:\\x', movimentos: [], grupos: [], pastasACriar: [] }
const rel: Relatorio = { movidos: 1, pulados: [] }

const organizando: Tela = { tipo: 'organizando', plano, progresso: null }
const desfazendo: Tela = { tipo: 'desfazendo', progresso: null }
const concluido: Tela = { tipo: 'concluido', relatorio: rel, plano }
const desfeito: Tela = { tipo: 'desfeito', relatorio: rel, podeDesfazer: false }

describe('proximaExibida', () => {
  it('segura organizando até a animação alcançar o concluído', () => {
    expect(proximaExibida(organizando, concluido)).toBe(organizando)
  })

  it('segura desfazendo até a animação alcançar o desfeito', () => {
    expect(proximaExibida(desfazendo, desfeito)).toBe(desfazendo)
  })

  it('deixa a falha passar na hora, mesmo no meio da animação', () => {
    const falha: Tela = { tipo: 'falha', motivo: 'desconhecido' }
    expect(proximaExibida(organizando, falha)).toBe(falha)
    expect(proximaExibida(desfazendo, falha)).toBe(falha)
  })

  it('acompanha o progresso enquanto organiza', () => {
    const outro: Tela = {
      ...organizando,
      progresso: { feitos: 1, total: 2, nome: 'a', categoria: 'Outros' }
    }
    expect(proximaExibida(organizando, outro)).toBe(outro)
  })

  it('qualquer outra troca de tela passa direto', () => {
    const inicio: Tela = { tipo: 'inicio' }
    const previa: Tela = { tipo: 'previa', plano }
    expect(proximaExibida(inicio, { tipo: 'carregando', pasta: 'C:\\x' })).toEqual({
      tipo: 'carregando',
      pasta: 'C:\\x'
    })
    expect(proximaExibida(previa, organizando)).toBe(organizando)
    expect(proximaExibida(concluido, desfazendo)).toBe(desfazendo)
    expect(proximaExibida(desfeito, inicio)).toBe(inicio)
    expect(proximaExibida(concluido, concluido)).toBe(concluido)
  })
})
