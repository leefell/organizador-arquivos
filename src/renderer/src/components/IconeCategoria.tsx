import type { Categoria } from '../../../main/core/types'
import { COR } from './cores'

const DESENHO: Record<Categoria, React.JSX.Element> = {
  Imagens: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17l5-4.5 3.5 3 3-2.5L20 17" />
    </>
  ),
  Documentos: (
    <>
      <path d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5z" />
      <path d="M14 3.5V8h4.5M8.5 12.5h7M8.5 16h5" />
    </>
  ),
  Planilhas: (
    <>
      <rect x="4" y="4.5" width="16" height="15" rx="2" />
      <path d="M4 9.5h16M4 14.5h16M10 4.5v15" />
    </>
  ),
  Apresentações: (
    <>
      <rect x="3.5" y="4.5" width="17" height="11" rx="1.8" />
      <path d="M12 15.5v4M8.5 20h7M8 12l2.5-3 2 2 3-3.5" />
    </>
  ),
  Vídeos: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
      <path d="M10.5 9.3v5.4l4.5-2.7z" />
    </>
  ),
  Áudios: (
    <>
      <path d="M9.5 17.5V6l9-1.8v11.3" />
      <circle cx="7.5" cy="17.5" r="2" />
      <circle cx="16.5" cy="15.5" r="2" />
    </>
  ),
  Compactados: (
    <>
      <path d="M4.5 8l7.5-4 7.5 4v8.5l-7.5 4-7.5-4z" />
      <path d="M4.5 8l7.5 4 7.5-4M12 12v8.5" />
    </>
  ),
  Instaladores: (
    <>
      <path d="M12 4v10M8 10.5l4 4 4-4" />
      <path d="M4.5 15.5v2.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-2.5" />
    </>
  ),
  Código: <path d="M9 8l-4.5 4L9 16M15 8l4.5 4-4.5 4M13.2 6l-2.4 12" />,
  Outros: (
    <>
      <circle cx="6.5" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="17.5" cy="12" r="1.4" />
    </>
  )
}

interface Props {
  categoria: Categoria
  tamanho?: number
}

// Ladrilho colorido com o desenho da categoria.
export function IconeCategoria({ categoria, tamanho = 40 }: Props): React.JSX.Element {
  return (
    <span
      className="icone-categoria"
      style={{ '--cor': COR[categoria], width: tamanho, height: tamanho } as React.CSSProperties}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={tamanho * 0.6} height={tamanho * 0.6}>
        {DESENHO[categoria]}
      </svg>
    </span>
  )
}
