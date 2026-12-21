import type { Tela } from '../state'

const emCoreografia = (t: Tela): boolean => t.tipo === 'organizando' || t.tipo === 'desfazendo'
const terminal = (t: Tela): boolean => t.tipo === 'concluido' || t.tipo === 'desfeito'

// Qual tela mostrar agora. Organizando/desfazendo ficam na tela até a animação alcançar o
// trabalho real (ela avisa ao terminar); todo o resto, falhas inclusive, passa na hora.
export function proximaExibida(exibida: Tela, tela: Tela): Tela {
  return emCoreografia(exibida) && terminal(tela) ? exibida : tela
}
