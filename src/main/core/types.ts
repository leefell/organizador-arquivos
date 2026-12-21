export type Categoria = 'Imagens' | 'Documentos' | 'Planilhas' | 'Apresentações' | 'Vídeos'
  | 'Áudios' | 'Compactados' | 'Instaladores' | 'Código' | 'Outros'

export interface Movimento { nome: string; nomeFinal: string; categoria: Categoria; de: string; para: string }
export interface GrupoPrevia { categoria: Categoria; nomePasta: string; arquivos: string[] }
export interface Plano { pasta: string; movimentos: Movimento[]; grupos: GrupoPrevia[]; pastasACriar: string[] }

export type MotivoPulo = 'em-uso' | 'sem-permissao' | 'nao-encontrado' | 'destino-ocupado' | 'erro'
/**
 * `ondeEsta`: no desfazer, quando o arquivo continua dentro da pasta organizada, onde ele está
 * (relativo à pasta escolhida, ex. "Imagens\\foto (2).jpg").
 */
export interface ItemPulado { nome: string; motivo: MotivoPulo; ondeEsta?: string }
export interface Relatorio { movidos: number; pulados: ItemPulado[] }
export interface Progresso { feitos: number; total: number; nome: string; categoria: Categoria }

export type EstadoDiario = 'em-andamento' | 'concluido' | 'desfeito'
export interface ItemDiario { de: string; para: string; estado: 'pendente' | 'movido' | 'pulado' }
export interface Diario { id: string; pasta: string; criadoEm: string; estado: EstadoDiario; pastasCriadas: string[]; itens: ItemDiario[] }

export type ErroPasta = 'pasta-proibida' | 'pasta-inexistente' | 'sem-permissao' | 'nao-e-pasta'
