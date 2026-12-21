import { extname } from 'path'
import type { Categoria } from './types'

export const CATEGORIAS: readonly Categoria[] = [
  'Imagens', 'Documentos', 'Planilhas', 'Apresentações', 'Vídeos',
  'Áudios', 'Compactados', 'Instaladores', 'Código', 'Outros'
]

const MAPA = new Map<string, Categoria>()

const grupos: [Categoria, string][] = [
  ['Imagens', 'jpg jpeg png gif bmp webp svg ico tif tiff heic heif raw psd'],
  ['Documentos', 'pdf doc docx odt rtf txt md epub'],
  ['Planilhas', 'xls xlsx xlsm ods csv'],
  ['Apresentações', 'ppt pptx odp key'],
  ['Vídeos', 'mp4 mkv avi mov wmv webm flv m4v 3gp'],
  ['Áudios', 'mp3 wav flac aac ogg m4a wma opus'],
  ['Compactados', 'zip rar 7z tar gz bz2 xz iso'],
  ['Instaladores', 'exe msi msix appx apk'],
  ['Código', 'js ts jsx tsx py java c cpp cs go rs php rb html css json xml yml yaml sql sh bat ps1']
]

for (const [categoria, exts] of grupos) {
  for (const ext of exts.split(' ')) MAPA.set(ext, categoria)
}

export function classificar(nomeArquivo: string): Categoria {
  const ext = extname(nomeArquivo).slice(1).toLowerCase()
  return MAPA.get(ext) ?? 'Outros'
}
