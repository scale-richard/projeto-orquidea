import { useSala3D } from '../cenas/useSala3D'

export default function Telao() {
  const { pronta } = useSala3D('sala')

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'grid', placeItems: 'center' }}>
      {!pronta && <p style={{ fontFamily: 'var(--label)', letterSpacing: '.18em' }}>SEM WEBGL NESTE NAVEGADOR</p>}
    </div>
  )
}
