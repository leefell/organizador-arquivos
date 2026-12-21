import type { Categoria } from '../../../main/core/types'

// Cor de cada categoria: tons quentes e distintos, para o olho achar o cartão rápido.
export const COR: Record<Categoria, string> = {
  Imagens: '#d9694a',
  Documentos: '#4f74b0',
  Planilhas: '#3f9466',
  Apresentações: '#d8902a',
  Vídeos: '#9a56a6',
  Áudios: '#2f9494',
  Compactados: '#9b6e42',
  Instaladores: '#6366c2',
  Código: '#4a5866',
  Outros: '#8f857a'
}
