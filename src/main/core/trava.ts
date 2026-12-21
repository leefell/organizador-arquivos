let ocupado = false

/**
 * Garante que só uma operação no disco (organizar ou desfazer) rode por vez.
 * Uma segunda chamada enquanto outra roda é rejeitada sem executar `fn`.
 */
export async function comTrava<T>(fn: () => Promise<T>): Promise<T> {
  if (ocupado) throw new Error('organizacao-em-andamento')
  ocupado = true
  try {
    return await fn()
  } finally {
    ocupado = false
  }
}
