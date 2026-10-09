import { useCallback, useEffect, useRef, useState } from 'react'
import { lerBanco, trilha as sóTrilha } from '../dados/banco'
import { usePartida, ouvirOutrasAbas, ROTULO_FASE, pontuar, ranking } from '../estado/partida'
import { runner } from '../runner'
import type { Spec } from '../runner/tipos'

const PROXIMO: Record<string, string> = {
  lobby: 'Liberar ocorrência 1',
  ocorrencia: 'Encerrar o tempo',
  parecer: 'Mostrar o quadro',
  quadro: 'Seguir',
  fim: '—',
}

export default function Host() {
  const p = usePartida()
  const { defina, avance, reinicie, mute, trilha, api } = usePartida()
  const [erro, setErro] = useState('')
  const [julgando, setJulgando] = useState('')
  const emCurso = useRef(false)
  const montado = useRef(true)
  // O StrictMode desmonta e remonta: sem reerguer a flag aqui, ela ficava
  // falsa para sempre e a tela parava de mostrar o andamento do julgamento.
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(ouvirOutrasAbas, [])

  const carregar = useCallback(
    (bruto: unknown) => {
      try {
        const b = lerBanco(bruto)
        defina(sóTrilha(b), b.api)
        setErro('')
      } catch (e) {
        setErro(String(e))
      }
    },
    [defina],
  )

  /**
   * Tenta abrir o dossiê servido ao lado do app. Em desenvolvimento ele está
   * lá; em produção não, porque leva os gabaritos dentro — e aí a tentativa
   * falha e cai no seletor de arquivo, que é o caminho previsto.
   *
   * Não dá para condicionar isto a `import.meta.env.DEV`: esse valor segue o
   * NODE_ENV do processo que subiu o Vite, então uma máquina com
   * NODE_ENV=production no ambiente roda o servidor de desenvolvimento
   * se declarando produção e o carregamento nunca acontece, sem erro nenhum.
   */
  useEffect(() => {
    if (trilha.length) return
    let vivo = true
    ;(async () => {
      try {
        const r = await fetch('/src/dados/desafios.json', { cache: 'no-store' })
        if (!r.ok) return // em produção é esperado: o host escolhe o arquivo
        const bruto = JSON.parse(await r.text())
        if (vivo) carregar(bruto)
      } catch (e) {
        if (vivo) setErro(`o dossiê está servido mas não abriu (${e}). Carregue o arquivo abaixo.`)
      }
    })()
    return () => {
      vivo = false
    }
  }, [carregar, trilha.length])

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

  /**
   * O julgamento roda aqui, no navegador do host: é o único lugar onde o
   * gabarito existe. Compara comportamento contra o gabarito nos cenários da
   * ocorrência — não o texto do código, para que soluções diferentes passem.
   *
   * O guard é "em curso", não "já julguei": o StrictMode executa todo efeito
   * duas vezes em dev, e um guard por chave fazia a segunda execução desistir
   * enquanto a primeira já tinha sido cancelada — ninguém julgava. A escrita
   * também não é abortada no cleanup: ela é idempotente e o resultado vale
   * mesmo se o componente re-renderizou no meio.
   */
  useEffect(() => {
    if (p.fase !== 'parecer' || !api || emCurso.current) return
    const d = trilha[p.indice]
    if (!d) return
    const pendentes = p.envios.filter((e) => e.key === d.key && e.aprovado === null)
    if (!pendentes.length) return

    emCurso.current = true
    const spec: Spec = {
      modo: 'api',
      fn: d.fn,
      gabarito: d.gabarito,
      casos: d.casos,
      limites: (d.limites ?? {}) as Record<string, number>,
      intervalo_s: d.intervalo_s ?? 0,
      base: api.base,
      token: api.token,
    }
    const limiteS = d.time_min * 60

    ;(async () => {
      try {
        const vereditos: Record<string, { ok: boolean; feedback: string; pontos: number }> = {}
        for (let i = 0; i < pendentes.length; i++) {
          const env = pendentes[i]!
          if (montado.current) setJulgando(`julgando ${i + 1}/${pendentes.length}`)
          const v = await runner.validar(env.codigo, spec)
          vereditos[env.agenteId] = {
            ok: v.ok,
            feedback: v.feedback,
            pontos: v.ok ? pontuar(d.level, env.segundos, limiteS) : 0,
          }
        }
        mute((atual) => ({
          ...atual,
          envios: atual.envios.map((e) => {
            const v = e.key === d.key ? vereditos[e.agenteId] : undefined
            return v ? { ...e, aprovado: v.ok, pontos: v.pontos, parecer: v.feedback } : e
          }),
          agentes: atual.agentes.map((a) => {
            const v = vereditos[a.id]
            return v ? { ...a, pontos: a.pontos + v.pontos } : a
          }),
        }))
      } catch (e) {
        if (montado.current) setErro('falha ao julgar: ' + String(e))
      } finally {
        emCurso.current = false
        if (montado.current) setJulgando('')
      }
    })()
  }, [p.fase, p.indice, p.envios, trilha, api, mute])

  const oc = p.vitrine[p.indice]
  const desta = p.envios.filter((e) => e.key === oc?.key)
  const aprovados = desta.filter((e) => e.aprovado === true).length

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '28px clamp(16px,4vw,48px)', maxWidth: 1100, margin: '0 auto' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <p style={rotulo}>Operação</p>
          <p style={{ fontFamily: 'var(--mono)', fontSize: '2rem', letterSpacing: '.2em', color: 'var(--gold)', margin: 0 }}>
            {p.codigo || '----'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--bone-2)' }}>
            {p.agentes.length} agente{p.agentes.length === 1 ? '' : 's'}
          </span>
          {p.codigo && <a href={`/telao/${p.codigo}`} target="_blank" rel="noopener">abrir telão</a>}
          <button onClick={reinicie} style={botaoVazado}>Nova sala</button>
        </div>
      </header>

      {erro && <p style={{ color: 'var(--crimson-hot)', fontFamily: 'var(--mono)', fontSize: 14 }}>{erro}</p>}

      {!trilha.length && (
        <p style={{ fontFamily: 'var(--mono)', fontSize: 14, lineHeight: 1.8, marginTop: 28 }}>
          Carregue o dossiê (<code>desafios.json</code>). Ele fica só neste navegador.
          <br />
          <input type="file" accept="application/json"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) carregar(JSON.parse(await f.text())) }} />
        </p>
      )}

      {!!trilha.length && (
        <>
          <section style={{ margin: '28px 0', display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
            <div>
              <p style={rotulo}>Agora</p>
              <h2 style={{ fontFamily: 'var(--title)', fontSize: '1.7rem', margin: 0 }}>{ROTULO_FASE[p.fase]}</h2>
            </div>
            {p.fase !== 'fim' && <button onClick={avance} style={botaoCheio}>{PROXIMO[p.fase]}</button>}
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--bone-2)' }}>→ ou espaço avança</span>
            {julgando && <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--gold)' }}>{julgando}</span>}
          </section>

          {p.fase !== 'lobby' && oc && (
            <section style={{ marginBottom: 24, fontFamily: 'var(--mono)', fontSize: 14, color: 'var(--bone-2)' }}>
              {desta.length} envio{desta.length === 1 ? '' : 's'} · {aprovados} aprovado{aprovados === 1 ? '' : 's'}
              <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0', display: 'grid', gap: 6 }}>
                {desta.map((e) => {
                  const a = p.agentes.find((x) => x.id === e.agenteId)
                  const cor = e.aprovado === null ? 'var(--bone-2)' : e.aprovado ? 'var(--gold)' : 'var(--crimson-hot)'
                  return (
                    <li key={e.agenteId}>
                      <details>
                        <summary style={{ cursor: 'pointer', color: cor }}>
                          {a?.avatar} {a?.nick ?? e.agenteId.slice(0, 6)} — {e.aprovado === null ? 'aguardando parecer' : e.aprovado ? `+${e.pontos}` : 'reprovou'}
                        </summary>
                        {e.parecer && <p style={{ color: cor, margin: '6px 0' }}>{e.parecer}</p>}
                        <pre style={{ background: 'var(--code-bg)', color: 'var(--code-ink)', padding: 10, borderRadius: 4, overflow: 'auto', fontSize: 12 }}>
                          {e.codigo}
                        </pre>
                      </details>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}

          <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
            {trilha.map((d, i) => {
              const corrente = i === p.indice && p.fase !== 'lobby'
              const marca = p.marcas[i]
              return (
                <li key={d.key} style={{
                  display: 'grid', gridTemplateColumns: '2.2rem 1fr auto', gap: 12, alignItems: 'center',
                  padding: '10px 14px', borderRadius: 4,
                  border: '1px solid rgba(232,224,210,.14)',
                  borderLeft: corrente ? '3px solid var(--crimson)' : '1px solid rgba(232,224,210,.14)',
                  opacity: marca ? 0.55 : 1,
                }}>
                  <span style={{ fontFamily: 'var(--mono)', color: marca === true ? 'var(--gold)' : marca === 'falhou' ? 'var(--crimson-hot)' : 'var(--bone-2)' }}>
                    {marca === true ? '✦' : marca === 'falhou' ? '✕' : i + 1}
                  </span>
                  <span style={{ fontFamily: 'var(--title)', fontWeight: 700 }}>{d.title}</span>
                  <span style={{ fontFamily: 'var(--label)', letterSpacing: '.14em', fontSize: '.8rem', color: `var(--${d.elemento})` }}>
                    {d.elemento} · {d.time_min} min
                  </span>
                </li>
              )
            })}
          </ol>

          {!!p.agentes.length && (
            <section style={{ marginTop: 28 }}>
              <p style={rotulo}>Quadro</p>
              <ol style={{ fontFamily: 'var(--mono)', fontSize: 14, lineHeight: 1.9, paddingLeft: '1.4em' }}>
                {ranking(p.agentes).map((a) => (
                  <li key={a.id}>{a.avatar} {a.name} — {a.total} pts</li>
                ))}
              </ol>
            </section>
          )}
        </>
      )}
    </div>
  )
}

const rotulo = { fontFamily: 'var(--label)', letterSpacing: '.18em', color: 'var(--bone-2)', margin: 0 } as const
const botaoBase = {
  font: 'inherit', fontFamily: 'var(--label)', textTransform: 'uppercase' as const,
  letterSpacing: '.12em', padding: '10px 20px', borderRadius: 4, cursor: 'pointer',
}
const botaoCheio = { ...botaoBase, background: 'var(--crimson)', color: '#F7EFE3', border: '1px solid var(--crimson)' }
const botaoVazado = { ...botaoBase, background: 'transparent', color: 'var(--bone)', border: '1px solid rgba(232,224,210,.28)' }
