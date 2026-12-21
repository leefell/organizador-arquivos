import { describe, expect, it } from 'vitest'
import { motivoDaFalha, reduzir, type Tela } from '../../src/renderer/src/state'
import type { Plano, Progresso, Relatorio } from '../../src/main/core/types'

const plano: Plano = {
  pasta: 'C:\\x',
  movimentos: [
    { nome: 'a.jpg', nomeFinal: 'a.jpg', categoria: 'Imagens', de: 'C:\\x\\a.jpg', para: 'C:\\x\\Imagens\\a.jpg' }
  ],
  grupos: [{ categoria: 'Imagens', nomePasta: 'Imagens', arquivos: ['a.jpg'] }],
  pastasACriar: ['C:\\x\\Imagens']
}
const planoVazio: Plano = { pasta: 'C:\\x', movimentos: [], grupos: [], pastasACriar: [] }
const prog: Progresso = { feitos: 1, total: 2, nome: 'a.jpg', categoria: 'Imagens' }
const rel: Relatorio = { movidos: 1, pulados: [] }

describe('reduzir', () => {
  it('escolheu leva de inicio a carregando', () => {
    expect(reduzir({ tipo: 'inicio' }, { tipo: 'escolheu', pasta: 'C:\\x' })).toEqual({
      tipo: 'carregando',
      pasta: 'C:\\x'
    })
  })
  it('previaPronta com plano sem movimentos vira vazia', () => {
    const t = reduzir({ tipo: 'carregando', pasta: 'C:\\x' }, { tipo: 'previaPronta', plano: planoVazio })
    expect(t).toEqual({ tipo: 'vazia', pasta: 'C:\\x' })
  })
  it('previaPronta com movimentos vira previa', () => {
    expect(reduzir({ tipo: 'carregando', pasta: 'C:\\x' }, { tipo: 'previaPronta', plano })).toEqual({
      tipo: 'previa',
      plano
    })
  })
  it('previaErro vira erro', () => {
    expect(
      reduzir({ tipo: 'carregando', pasta: 'C:\\' }, { tipo: 'previaErro', erro: 'pasta-proibida' })
    ).toEqual({ tipo: 'erro', erro: 'pasta-proibida' })
  })
  it('confirmou só vale em previa', () => {
    expect(reduzir({ tipo: 'previa', plano }, { tipo: 'confirmou' })).toEqual({
      tipo: 'organizando',
      plano,
      progresso: null
    })
    const inicio: Tela = { tipo: 'inicio' }
    expect(reduzir(inicio, { tipo: 'confirmou' })).toBe(inicio)
  })
  it('progresso atualiza organizando e desfazendo', () => {
    const o = reduzir({ tipo: 'organizando', plano, progresso: null }, { tipo: 'progresso', p: prog })
    expect(o).toEqual({ tipo: 'organizando', plano, progresso: prog })
    const d = reduzir({ tipo: 'desfazendo', progresso: null }, { tipo: 'progresso', p: prog })
    expect(d).toEqual({ tipo: 'desfazendo', progresso: prog })
  })
  it('progresso fora de organizando/desfazendo é ignorado', () => {
    const t: Tela = { tipo: 'inicio' }
    expect(reduzir(t, { tipo: 'progresso', p: prog })).toBe(t)
  })
  it('terminou leva organizando a concluido', () => {
    expect(reduzir({ tipo: 'organizando', plano, progresso: prog }, { tipo: 'terminou', relatorio: rel })).toEqual({
      tipo: 'concluido',
      relatorio: rel,
      plano
    })
  })
  it('desfazer vale em concluido, recuperacao e desfeito com nova tentativa', () => {
    const esperado = { tipo: 'desfazendo', progresso: null }
    expect(reduzir({ tipo: 'concluido', relatorio: rel, plano }, { tipo: 'desfazer' })).toEqual(esperado)
    expect(reduzir({ tipo: 'recuperacao', pasta: 'C:\\x', movidos: 3 }, { tipo: 'desfazer' })).toEqual(esperado)
    expect(
      reduzir({ tipo: 'desfeito', relatorio: rel, podeDesfazer: true }, { tipo: 'desfazer' })
    ).toEqual(esperado)
  })
  it('desfazer vale no início (a última organização, mesmo depois de reabrir o app)', () => {
    expect(reduzir({ tipo: 'inicio' }, { tipo: 'desfazer' })).toEqual({ tipo: 'desfazendo', progresso: null })
  })
  it('desfazer não vale em carregando', () => {
    const c: Tela = { tipo: 'carregando', pasta: 'C:\\x' }
    expect(reduzir(c, { tipo: 'desfazer' })).toBe(c)
  })
  it('desfazer não vale em previa nem em desfeito sem nova tentativa', () => {
    const p: Tela = { tipo: 'previa', plano }
    expect(reduzir(p, { tipo: 'desfazer' })).toBe(p)
    const d: Tela = { tipo: 'desfeito', relatorio: rel, podeDesfazer: false }
    expect(reduzir(d, { tipo: 'desfazer' })).toBe(d)
  })
  it('desfez leva desfazendo a desfeito sem nova tentativa', () => {
    expect(reduzir({ tipo: 'desfazendo', progresso: null }, { tipo: 'desfez', relatorio: rel })).toEqual({
      tipo: 'desfeito',
      relatorio: rel,
      podeDesfazer: false
    })
  })
  it('aindaPodeDesfazer marca desfeito para nova tentativa', () => {
    const t = reduzir({ tipo: 'desfeito', relatorio: rel, podeDesfazer: false }, { tipo: 'aindaPodeDesfazer' })
    expect(t).toEqual({ tipo: 'desfeito', relatorio: rel, podeDesfazer: true })
    const i: Tela = { tipo: 'inicio' }
    expect(reduzir(i, { tipo: 'aindaPodeDesfazer' })).toBe(i)
  })
  it('interrompida leva inicio a recuperacao', () => {
    expect(reduzir({ tipo: 'inicio' }, { tipo: 'interrompida', pasta: 'C:\\x', movidos: 4 })).toEqual({
      tipo: 'recuperacao',
      pasta: 'C:\\x',
      movidos: 4
    })
  })
  it('interrompida também vale a partir de uma falha de recuperação pendente', () => {
    const f: Tela = { tipo: 'falha', motivo: 'recuperacao-pendente' }
    expect(reduzir(f, { tipo: 'interrompida', pasta: 'C:\\x', movidos: 1 }).tipo).toBe('recuperacao')
  })
  it('falhou vale em qualquer tela de trabalho', () => {
    expect(reduzir({ tipo: 'organizando', plano, progresso: null }, { tipo: 'falhou', motivo: 'desconhecido' })).toEqual({
      tipo: 'falha',
      motivo: 'desconhecido'
    })
    expect(reduzir({ tipo: 'carregando', pasta: 'C:\\x' }, { tipo: 'falhou', motivo: 'sem-previa' })).toEqual({
      tipo: 'falha',
      motivo: 'sem-previa'
    })
    expect(reduzir({ tipo: 'desfazendo', progresso: null }, { tipo: 'falhou', motivo: 'desconhecido' })).toEqual({
      tipo: 'falha',
      motivo: 'desconhecido'
    })
  })
  it('clique duplo em Organizar: a rejeição da segunda chamada não derruba a primeira', () => {
    let t: Tela = { tipo: 'previa', plano }
    t = reduzir(t, { tipo: 'confirmou' })
    t = reduzir(t, { tipo: 'confirmou' })
    t = reduzir(t, { tipo: 'falhou', motivo: 'sem-previa' })
    expect(t.tipo).toBe('organizando')
    t = reduzir(t, { tipo: 'falhou', motivo: 'organizacao-em-andamento' })
    expect(t.tipo).toBe('organizando')
    t = reduzir(t, { tipo: 'terminou', relatorio: rel })
    expect(t).toEqual({ tipo: 'concluido', relatorio: rel, plano })
  })
  it('clique duplo em Desfazer: a rejeição da segunda chamada não derruba a primeira', () => {
    let t: Tela = { tipo: 'concluido', relatorio: rel, plano }
    t = reduzir(t, { tipo: 'desfazer' })
    t = reduzir(t, { tipo: 'desfazer' })
    t = reduzir(t, { tipo: 'falhou', motivo: 'organizacao-em-andamento' })
    expect(t.tipo).toBe('desfazendo')
    t = reduzir(t, { tipo: 'falhou', motivo: 'sem-previa' })
    expect(t.tipo).toBe('desfazendo')
    t = reduzir(t, { tipo: 'desfez', relatorio: rel })
    expect(t).toEqual({ tipo: 'desfeito', relatorio: rel, podeDesfazer: false })
  })
  it('voltarInicio sempre volta ao início', () => {
    expect(reduzir({ tipo: 'concluido', relatorio: rel, plano }, { tipo: 'voltarInicio' })).toEqual({ tipo: 'inicio' })
    expect(reduzir({ tipo: 'erro', erro: 'pasta-inexistente' }, { tipo: 'voltarInicio' })).toEqual({ tipo: 'inicio' })
  })
  it('escolheu fora de inicio é ignorado', () => {
    const t: Tela = { tipo: 'previa', plano }
    expect(reduzir(t, { tipo: 'escolheu', pasta: 'C:\\y' })).toBe(t)
  })
})

describe('motivoDaFalha', () => {
  it('reconhece erros embrulhados pelo Electron', () => {
    const e = (m: string): Error =>
      new Error(`Error invoking remote method 'organizar': Error: ${m}`)
    expect(motivoDaFalha(e('sem-previa'))).toBe('sem-previa')
    expect(motivoDaFalha(e('organizacao-em-andamento'))).toBe('organizacao-em-andamento')
    expect(motivoDaFalha(e('recuperacao-pendente'))).toBe('recuperacao-pendente')
    expect(motivoDaFalha(e('nada-para-desfazer'))).toBe('nada-para-desfazer')
  })
  it('qualquer outra coisa é desconhecido', () => {
    expect(motivoDaFalha(new Error('boom'))).toBe('desconhecido')
    expect(motivoDaFalha('texto')).toBe('desconhecido')
    expect(motivoDaFalha(undefined)).toBe('desconhecido')
  })
})
