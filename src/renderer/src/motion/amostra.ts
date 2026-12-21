// Com milhares de arquivos, só uma amostra voa até o cartão; o resto entra no contador.
// Divide os índices em `limite` faixas iguais e anima o primeiro de cada faixa.
export function deveAnimar(indice: number, total: number, limite = 60): boolean {
  if (indice < 0 || indice >= total) return false
  if (total <= limite) return true
  return Math.floor((indice * limite) / total) > Math.floor(((indice - 1) * limite) / total)
}
