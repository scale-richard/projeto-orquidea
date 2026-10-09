import { useEffect, useRef, useState } from 'react'
import { criarSala3D, type Sala3D, type Variante } from './sala'

/**
 * A cena se insere como primeiro filho do body e vive fora do React: é uma
 * camada de fundo, fixa, sem pointer-events. O React só a cria e destrói —
 * tentar reconciliá-la a cada render custaria caro e não traria nada.
 */
export function useSala3D(variante: Variante) {
  const cena = useRef<Sala3D | null>(null)
  const [pronta, setPronta] = useState(false)

  useEffect(() => {
    const c = criarSala3D(variante)
    cena.current = c
    setPronta(c !== null)
    return () => {
      c?.destruir()
      cena.current = null
      setPronta(false)
    }
  }, [variante])

  return { cena, pronta }
}
