import { useEffect, useMemo, useState } from 'react'
import Abertura, { aberturaJaVista } from '../componentes/Abertura'
import Editor from '../componentes/Editor'
import { usePartida, ouvirOutrasAbas, AVATARES } from '../estado/partida'
import { runner } from '../runner'
import type { ResultadoExemplo } from '../runner/tipos'
import s from './Jogador.module.css'

/** O enunciado vem com **negrito** e `código`; aqui vira HTML seguro, sem lib. */
function Enunciado({ texto }: { texto: string }) {
  const paragrafos = texto.split(/\n\s*\n/)
  return (
    <>
      {paragrafos.map((par, i) => (
        <p key={i}>
          {par.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((pedaco, j) => {
            if (pedaco.startsWith('**')) return <strong key={j}>{pedaco.slice(2, -2)}</strong>
            if (pedaco.startsWith('`')) return <code key={j}>{pedaco.slice(1, -1)}</code>
            return <span key={j}>{pedaco}</span>
          })}
        </p>
      ))}
    </>
  )
}

export default function Jogador() {
  const [abrindo, setAbrindo] = useState(() => !aberturaJaVista())
  const p = usePartida()
  const { entre, sele, euId } = usePartida()
  const [nick, setNick] = useState('')
  const [avatar, setAvatar] = useState(AVATARES[0]!)
  const [codigo, setCodigo] = useState('')
  const [exemplos, setExemplos] = useState<ResultadoExemplo[]>([])
  const [estado, setEstado] = useState('')

  useEffect(ouvirOutrasAbas, [])

  const oc = p.vitrine[p.indice]
  const eu = p.agentes.find((a) => a.id === euId)
  const meuEnvio = p.envios.find((e) => e.agenteId === euId && e.key === oc?.key)

  // cada ocorrência começa do código quebrado dela
  useEffect(() => {
    setCodigo(oc?.broken_code ?? '')
    setExemplos([])
    setEstado('')
  }, [oc?.key])

  const restante = useMemo(() => {
    if (!p.terminaEm) return 0
    return Math.max(0, Math.ceil((p.terminaEm - Date.now()) / 1000))
  }, [p.terminaEm])
  const [relogio, setRelogio] = useState(restante)
  useEffect(() => {
    const t = setInterval(() => {
      setRelogio(p.terminaEm ? Math.max(0, Math.ceil((p.terminaEm - Date.now()) / 1000)) : 0)
    }, 500)
    return () => clearInterval(t)
  }, [p.terminaEm])

  if (abrindo) return <Abertura aoTerminar={() => setAbrindo(false)} />

  if (!eu) {
    return (
      <div className={s.centro}>
        <form
          className={s.cartao}
          onSubmit={(e) => {
            e.preventDefault()
            if (nick.trim()) entre(nick.trim().slice(0, 24), avatar)
          }}
        >
          <p className={s.ficha}>Ordo Realitas · célula gc-26</p>
          <h1>Identifique-se, agente</h1>
          <label htmlFor="nick">Nome de campo</label>
          <input id="nick" value={nick} onChange={(e) => setNick(e.target.value)} maxLength={24} autoFocus />
          <label>Marca</label>
          <div className={s.avatares}>
            {AVATARES.map((a) => (
              <button key={a} type="button" aria-pressed={a === avatar} onClick={() => setAvatar(a)}>
                {a}
              </button>
            ))}
          </div>
          <button type="submit" style={{ ...botao, width: '100%', marginTop: 20 }}>Entrar na operação</button>
        </form>
      </div>
    )
  }

  if (p.fase !== 'ocorrencia' || !oc) {
    return (
      <div className={s.centro}>
        <div>
          <p className={s.ficha} style={{ color: 'var(--bone-2)' }}>{eu.avatar} {eu.nick} · {eu.pontos} pts</p>
          <h1 style={{ fontFamily: 'var(--title)', fontSize: 'clamp(1.6rem,4vw,2.4rem)', margin: '12px 0 0' }}>
            {p.fase === 'fim' ? 'A Orquídea abriu.' : 'Aguarde a próxima ocorrência.'}
          </h1>
          {meuEnvio?.parecer && (
            <p style={{ fontFamily: 'var(--mono)', fontSize: 14, maxWidth: '60ch', margin: '16px auto 0', color: meuEnvio.aprovado ? 'var(--gold)' : 'var(--crimson-hot)' }}>
              {meuEnvio.parecer}
            </p>
          )}
        </div>
      </div>
    )
  }

  const travado = !!meuEnvio

  async function testar() {
    if (!p.api) return
    setEstado(runner.pronto ? 'rodando os exemplos…' : 'carregando o Python (só na primeira vez)…')
    const r = await runner.exemplos(codigo, oc!.examples, p.api.base, p.api.token)
    setExemplos(r.results)
    setEstado(r.error ?? '')
  }

  function selar() {
    const gastos = oc!.time_min * 60 - relogio
    sele(codigo, Math.max(0, gastos))
  }

  return (
    <div className={s.pagina}>
      <div className={s.topo}>
        <span style={{ fontFamily: 'var(--label)', letterSpacing: '.14em' }}>{eu.avatar} {eu.nick}</span>
        <span style={{ fontFamily: 'var(--mono)', color: relogio <= 30 ? 'var(--crimson-hot)' : 'var(--bone)' }}>
          {String(Math.floor(relogio / 60)).padStart(2, '0')}:{String(relogio % 60).padStart(2, '0')}
        </span>
      </div>

      <div className={s.corpo}>
        <article className={s.dossie}>
          <p className={s.ficha}>Ocorrência {String(p.indice + 1).padStart(2, '0')} · {oc.elemento} · {oc.level}</p>
          <h1>{oc.title}</h1>
          <div style={{ marginTop: 14 }}><Enunciado texto={oc.story} /></div>
        </article>

        <section>
          <Editor valor={codigo} aoMudar={setCodigo} travado={travado} />

          <div className={s.acoes}>
            <button onClick={testar} disabled={travado} style={botaoVazado}>Testar</button>
            <button onClick={selar} disabled={travado} style={botao}>
              {travado ? 'Selado' : 'Selar resposta'}
            </button>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--bone-2)' }}>
              {travado ? 'envio único — aguarde o parecer' : estado || 'testar não envia; selar envia, e é uma vez só'}
            </span>
          </div>

          {!!exemplos.length && (
            <ul className={s.exemplos}>
              {exemplos.map((r, i) => (
                <li key={i} className={`${s.ex} ${r.ok ? s.ok : s.nao}`}>
                  <i />
                  <div>
                    <div>{r.call}</div>
                    <div className={s.esperado}>esperado: {r.expected}</div>
                    {!r.ok && <span className={s.obtido}>obtido: {r.got}</span>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}

const base = {
  font: 'inherit', fontFamily: 'var(--label)', textTransform: 'uppercase' as const,
  letterSpacing: '.12em', padding: '11px 22px', borderRadius: 4, cursor: 'pointer',
}
const botao = { ...base, background: 'var(--crimson)', color: '#F7EFE3', border: '1px solid var(--crimson)' }
const botaoVazado = { ...base, background: 'transparent', color: 'var(--bone)', border: '1px solid rgba(232,224,210,.28)' }
