import type { ErroPasta, Plano, Progresso, Relatorio } from '../main/core/types'

export interface OrganizadorApi {
  escolherPasta(): Promise<string | null>
  caminhoDoArquivoArrastado(f: File): string
  previsualizar(
    pasta: string
  ): Promise<{ ok: true; plano: Plano } | { ok: false; erro: ErroPasta }>
  organizar(): Promise<Relatorio>
  desfazer(): Promise<Relatorio>
  temDesfazer(): Promise<boolean>
  ultimaOrganizacao(): Promise<{ pasta: string } | null>
  verificarInterrupcao(): Promise<{ pasta: string; movidos: number } | null>
  manterAssim(): Promise<void>
  aoProgredir(cb: (p: Progresso) => void): () => void
}

declare global {
  interface Window {
    organizador: OrganizadorApi
  }
}
