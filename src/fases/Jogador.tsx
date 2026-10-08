import { useState } from 'react'
import Abertura, { aberturaJaVista } from '../componentes/Abertura'

export default function Jogador() {
  const [abrindo, setAbrindo] = useState(() => !aberturaJaVista())

  if (abrindo) return <Abertura aoTerminar={() => setAbrindo(false)} />

  return (
    <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}>
      Jogador — cena 3D entra na onda 2
    </div>
  )
}
