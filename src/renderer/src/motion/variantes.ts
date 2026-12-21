import { stagger, type Transition, type Variants } from 'motion/react'

// Molas da interface: nada de curvas lineares. `visualDuration` diz quanto tempo o movimento
// parece durar; `bounce` é o quanto ele passa do ponto e volta.
export const mola = {
  suave: { type: 'spring', visualDuration: 0.45, bounce: 0.15 },
  viva: { type: 'spring', visualDuration: 0.35, bounce: 0.3 },
  palco: { type: 'spring', visualDuration: 0.6, bounce: 0.18 },
  traco: { type: 'spring', visualDuration: 0.7, bounce: 0.1 }
} satisfies Record<string, Transition>

// Troca de tela (AnimatePresence mode="wait"): entra subindo de leve, sai sumindo para cima.
export const tela: Variants = {
  inicial: { opacity: 0, y: 18 },
  visivel: { opacity: 1, y: 0, transition: mola.suave },
  saindo: { opacity: 0, y: -12, transition: { type: 'spring', visualDuration: 0.25, bounce: 0 } }
}

// Contêiner que solta os filhos em cascata.
export function cascata(intervalo = 0.06, atraso = 0): Variants {
  return {
    inicial: {},
    visivel: { transition: { delayChildren: stagger(intervalo, { startDelay: atraso }) } }
  }
}

export const cartao: Variants = {
  inicial: { opacity: 0, y: 22, scale: 0.94 },
  visivel: { opacity: 1, y: 0, scale: 1, transition: mola.viva }
}

export const surgir: Variants = {
  inicial: { opacity: 0, y: 10 },
  visivel: { opacity: 1, y: 0, transition: mola.suave }
}

// Para a lista de pulados: aparece devagar, sem chamar atenção.
export const calmo: Variants = {
  inicial: { opacity: 0, y: 6 },
  visivel: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', visualDuration: 0.8, bounce: 0, delay: 0.5 }
  }
}
