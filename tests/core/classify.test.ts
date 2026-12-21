import { describe, expect, test } from 'vitest'
import { CATEGORIAS, classificar } from '../../src/main/core/classify'

describe('classificar', () => {
  test.each([
    ['foto.JPG', 'Imagens'], ['contrato.pdf', 'Documentos'], ['notas.XLSX', 'Planilhas'],
    ['aula.mp4', 'Vídeos'], ['setup.exe', 'Instaladores'], ['backup.tar.gz', 'Compactados'],
    ['Makefile', 'Outros'], ['atalho.lnk', 'Outros'], ['arquivo.xyz', 'Outros'],
    ['relatório final 😀.pdf', 'Documentos'], ['.gitignore', 'Outros'],
  ])('%s → %s', (nome, cat) => expect(classificar(nome)).toBe(cat))
})

test('CATEGORIAS tem exatamente as dez pastas esperadas', () => {
  expect(CATEGORIAS).toEqual([
    'Imagens', 'Documentos', 'Planilhas', 'Apresentações', 'Vídeos',
    'Áudios', 'Compactados', 'Instaladores', 'Código', 'Outros'
  ])
})
