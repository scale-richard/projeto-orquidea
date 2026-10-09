import { useEffect, useState } from 'react'
import { useSala3D } from '../cenas/useSala3D'
import { usePartida, ouvirOutrasAbas, ranking } from '../estado/partida'

const doisDigitos = (n: number) => String(n).padStart(2, '0')

export default function Telao() {
  const { cena, pronta } = useSala3D('sala')
  const p = usePartida()
  const [restante, setRestante] = useState(0)

  useEffect(ouvirOutrasAbas, [])

  // O relógio é do telão: a cena precisa de tempoFrac a cada quadro, e a turma
  // precisa ver o número descendo. Um intervalo só alimenta os dois.
  useEffect(() => {
    const tique = () => {
      const atual = usePartida.getState()
      const oc = atual.vitrine[atual.indice]
      const total = (oc?.time_min ?? 1) * 60_000
      const falta = atual.terminaEm ? Math.max(0, atual.terminaEm - Date.now()) : 0
      setRestante(Math.ceil(falta / 1000))
      cena.current?.estado({
        fase: atual.fase,
        ativo: atual.indice,
        marcas: atual.marcas,
        tempoFrac: atual.fase === 'ocorrencia' ? falta / total : 1,
        doc: oc && atual.fase === 'ocorrencia'
          ? { chave: oc.key, idx: atual.indice + 1, nivel: oc.level, elemento: oc.elemento }
          : null,
      })
    }
    tique()
    const t = setInterval(tique, 200)
    return () => clearInterval(t)
  }, [cena, p.fase, p.indice, p.terminaEm, p.marcas])

  // O quadro e o pódio são montados uma vez por fase: remontar a cada tique
  // recriaria geometria e textura 60 vezes por segundo.
  useEffect(() => {
    if (p.fase === 'quadro') cena.current?.quadro(ranking(p.agentes))
    if (p.fase === 'fim') cena.current?.podio(ranking(p.agentes))
  }, [cena, p.fase, p.agentes])

  const oc = p.vitrine[p.indice]
  const enviaram = p.envios.filter((e) => e.key === oc?.key).length

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', padding: '3vw 4vw', display: 'flex', flexDirection: 'column' }}>
      {!pronta && <p style={{ fontFamily: 'var(--label)', letterSpacing: '.18em' }}>SEM WEBGL NESTE NAVEGADOR</p>}

      {p.fase === 'lobby' && (
        <div style={{ margin: 'auto', textAlign: 'center' }}>
          <p style={{ fontFamily: 'var(--label)', letterSpacing: '.16em', color: 'var(--bone-2)', margin: 0 }}>
            Operação
          </p>
          <p style={{ fontFamily: 'var(--mono)', fontSize: 'clamp(4rem,12vw,10rem)', letterSpacing: '.1em', margin: '.2em 0 0', lineHeight: 1 }}>
            {p.codigo || '----'}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.7vw', justifyContent: 'center', marginTop: '2vw' }}>
            {p.agentes.map((a) => (
              <span key={a.id} style={{
                border: '1px solid rgba(232,224,210,.25)', borderRadius: 3,
                padding: '.4vw 1.1vw', fontSize: 'clamp(.95rem,1.6vw,1.45rem)',
              }}>
                {a.avatar} {a.nick}
              </span>
            ))}
          </div>
        </div>
      )}

      {p.fase === 'ocorrencia' && oc && (
        <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '3vw' }}>
          <div>
            <p style={{ fontFamily: 'var(--label)', letterSpacing: '.16em', color: `var(--${oc.elemento})`, margin: 0 }}>
              Ocorrência {doisDigitos(p.indice + 1)} · {oc.elemento}
            </p>
            <h1 style={{ fontFamily: 'var(--title)', fontSize: 'clamp(2rem,4.4vw,4rem)', margin: '.1em 0 0', maxWidth: '17ch' }}>
              {oc.title}
            </h1>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ fontFamily: 'var(--mono)', fontSize: 'clamp(2.4rem,6vw,5rem)', margin: 0, color: restante <= 30 ? 'var(--crimson-hot)' : 'var(--bone)' }}>
              {doisDigitos(Math.floor(restante / 60))}:{doisDigitos(restante % 60)}
            </p>
            <p style={{ fontFamily: 'var(--label)', letterSpacing: '.16em', color: 'var(--bone-2)', margin: 0 }}>
              {enviaram} de {p.agentes.length} selaram
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
