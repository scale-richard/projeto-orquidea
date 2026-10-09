import { useCallback, useEffect, useState } from 'react'
import { lerBanco, trilha as sóTrilha } from '../dados/banco'
import { usePartida, ouvirOutrasAbas, ROTULO_FASE } from '../estado/partida'

const PROXIMO: Record<string, string> = {
  lobby: 'Liberar ocorrência 1',
  ocorrencia: 'Encerrar o tempo',
  parecer: 'Mostrar o quadro',
  quadro: 'Seguir',
  fim: '—',
}

export default function Host() {
  const p = usePartida()
  const { defina, avance, reinicie, trilha } = usePartida()
  const [erro, setErro] = useState('')

  useEffect(ouvirOutrasAbas, [])

  const carregar = useCallback(
    (bruto: unknown) => {
      try {
        defina(sóTrilha(lerBanco(bruto)))
        setErro('')
      } catch (e) {
        setErro(String(e))
      }
    },
    [defina],
  )

  // Em dev o dossiê é servido; em produção não, porque leva os gabaritos dentro.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    fetch('/src/dados/desafios.json')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(carregar)
      .catch(() => {})
  }, [carregar])

  // O passador de slides manda seta e espaço: é com ele que a aula é conduzida.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== ' ') return
      if (e.target instanceof HTMLElement && /input|textarea/i.test(e.target.tagName)) return
      e.preventDefault()
      avance()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [avance])

  const fim = p.fase === 'fim'

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '28px clamp(16px,4vw,48px)', maxWidth: 1100, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p style={{ fontFamily: 'var(--label)', letterSpacing: '.18em', color: 'var(--bone-2)', margin: 0 }}>Operação</p>
          <p style={{ fontFamily: 'var(--mono)', fontSize: '2rem', letterSpacing: '.2em', color: 'var(--gold)', margin: 0 }}>
            {p.codigo || '----'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          {p.codigo && (
            <a href={`/telao/${p.codigo}`} target="_blank" rel="noopener" style={{ alignSelf: 'center' }}>
              abrir telão
            </a>
          )}
          <button onClick={reinicie} style={botaoVazado}>Nova sala</button>
        </div>
      </header>

      {erro && <p style={{ color: 'var(--crimson-hot)', fontFamily: 'var(--mono)', fontSize: 14 }}>{erro}</p>}

      {!trilha.length && (
        <p style={{ fontFamily: 'var(--mono)', fontSize: 14, lineHeight: 1.8, marginTop: 28 }}>
          Carregue o dossiê (<code>src/dados/desafios.json</code>). Ele fica só neste navegador.
          <br />
          <input
            type="file"
            accept="application/json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f) carregar(JSON.parse(await f.text()))
            }}
          />
        </p>
      )}

      {!!trilha.length && (
        <>
          <section style={{ margin: '28px 0', display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <div>
              <p style={{ fontFamily: 'var(--label)', letterSpacing: '.16em', color: 'var(--bone-2)', margin: 0 }}>Agora</p>
              <h2 style={{ fontFamily: 'var(--title)', fontSize: '1.7rem', margin: 0 }}>{ROTULO_FASE[p.fase]}</h2>
            </div>
            {!fim && (
              <button onClick={avance} style={botaoCheio}>
                {PROXIMO[p.fase]}
              </button>
            )}
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--bone-2)' }}>
              → ou espaço avança
            </span>
          </section>

          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {trilha.map((d, i) => {
              const corrente = i === p.indice && p.fase !== 'lobby'
              const selada = p.marcas[i] === true
              return (
                <li
                  key={d.key}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '2.2rem 1fr auto',
                    gap: 12,
                    alignItems: 'center',
                    padding: '10px 14px',
                    borderRadius: 4,
                    border: '1px solid rgba(232,224,210,.14)',
                    borderLeft: corrente ? '3px solid var(--crimson)' : '1px solid rgba(232,224,210,.14)',
                    opacity: selada ? 0.55 : 1,
                  }}
                >
                  <span style={{ fontFamily: 'var(--mono)', color: selada ? 'var(--gold)' : 'var(--bone-2)' }}>
                    {selada ? '✦' : i + 1}
                  </span>
                  <span style={{ fontFamily: 'var(--title)', fontWeight: 700 }}>{d.title}</span>
                  <span style={{ fontFamily: 'var(--label)', letterSpacing: '.14em', fontSize: '.8rem', color: `var(--${d.elemento})` }}>
                    {d.elemento} · {d.time_min} min
                  </span>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

const botaoBase = {
  font: 'inherit',
  fontFamily: 'var(--label)',
  textTransform: 'uppercase' as const,
  letterSpacing: '.12em',
  padding: '10px 20px',
  borderRadius: 4,
  cursor: 'pointer',
}
const botaoCheio = { ...botaoBase, background: 'var(--crimson)', color: '#F7EFE3', border: '1px solid var(--crimson)' }
const botaoVazado = { ...botaoBase, background: 'transparent', color: 'var(--bone)', border: '1px solid rgba(232,224,210,.28)' }
