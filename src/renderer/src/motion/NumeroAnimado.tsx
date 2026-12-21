import { useEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'motion/react'

interface Props {
  valor: number
  atraso?: number
  className?: string
}

// Número que sobe (ou desce) até o valor com uma mola. Escreve direto no texto do elemento,
// sem renderizar o React a cada quadro.
export function NumeroAnimado({ valor, atraso = 0, className }: Props): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const atual = useRef(0)
  const reduzido = useReducedMotion()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const escrever = (v: number): void => {
      atual.current = v
      el.textContent = String(Math.round(v))
    }
    if (reduzido) {
      escrever(valor)
      return
    }
    const controle = animate(atual.current, valor, {
      type: 'spring',
      visualDuration: 0.9,
      bounce: 0,
      delay: atraso,
      onUpdate: escrever
    })
    return () => controle.stop()
  }, [valor, atraso, reduzido])

  return (
    <span ref={ref} className={className}>
      0
    </span>
  )
}
