import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { ligar as ligarSom, definirPadrao, ambienteLigar, ambienteDesligar, somMarca, somAbertura } from '../som'
import { useSala3D } from '../cenas/useSala3D'
import { usePartida, ouvirPartida, ranking } from '../estado/partida'
import { Logo, Selo, PilulaNivel, PilulaElemento, AmpulhetaTV, Texto } from '../componentes/ui'

export default function Telao() {
  const { cena, pronta } = useSala3D('sala')
  const p = usePartida()
  const [restante, setRestante] = useState(0)

  useEffect(ouvirPartida, [])

  /**
   * O telão é projetado, não clicado: não há gesto do usuário para liberar o
   * áudio. Qualquer tecla ou clique na sala serve, e o passador de slides do
   * host conta — por isso escuta os dois.
   */
  // O código está no endereço: é por ele que o telão acha a sala, e é o que
  // permite projetar de outra máquina que nunca conduziu nada.
  const { codigo } = useParams()
  useEffect(() => {
    if (codigo) void usePartida.getState().espelhe(codigo)
  }, [codigo])

  /**
   * Durante a ocorrência, o telão relê a sala sozinho.
   *
   * O Realtime também passa pelo RLS: como o telão não pode ler envios, ele
   * nunca é avisado de uma selagem e o contador de arquivos selados ficava
   * parado em zero até a fase virar — justo a barra que deveria mostrar a
   * turma entregando. Reler de três em três segundos é barato (é uma tela só)
   * e devolve o movimento para o projetor.
   */
  useEffect(() => {
    if (!codigo || (p.fase !== 'ocorrencia' && p.fase !== 'parecer')) return
    const t = setInterval(() => void usePartida.getState().espelhe(codigo), 3000)
    return () => clearInterval(t)
  }, [codigo, p.fase])

  useEffect(() => definirPadrao(false), [])

  useEffect(() => {
    const acordar = () => ligarSom()
    addEventListener('pointerdown', acordar)
    addEventListener('keydown', acordar)
    return () => {
      removeEventListener('pointerdown', acordar)
      removeEventListener('keydown', acordar)
    }
  }, [])

  // Uma marca acendendo é o beat da dinâmica: merece som próprio.
  const selasRef = useRef(0)
  useEffect(() => {
    const acesas = p.marcas.filter((m) => m === true).length
    if (acesas > selasRef.current) somMarca()
    selasRef.current = acesas
  }, [p.marcas])

  useEffect(() => {
    if (p.fase === 'ocorrencia') {
      somAbertura()
      ambienteLigar()
      return () => ambienteDesligar()
    }
    ambienteDesligar()
  }, [p.fase, p.indice])
  // Sem `retome()` aqui: `espelhe` já cobre os dois casos — a sala guardada e
  // a sala só nomeada no endereço. Os dois juntos corriam, e o retome, que não
  // acha nada num navegador novo, zerava o que o espelho tinha acabado de
  // carregar; o telão de outra máquina abria em branco.

  // O relógio é do telão: a cena precisa de tempoFrac a cada quadro e a turma
  // precisa ver o número descendo. Um intervalo só alimenta os dois.
  useEffect(() => {
    const tique = () => {
      const a = usePartida.getState()
      const oc = a.vitrine[a.indice]
      const total = (oc?.time_min ?? 1) * 60_000
      const falta = a.terminaEm ? Math.max(0, a.terminaEm - Date.now()) : 0
      setRestante(Math.ceil(falta / 1000))
      cena.current?.estado({
        fase: a.fase,
        ativo: a.indice,
        marcas: a.marcas,
        tempoFrac: a.fase === 'ocorrencia' ? falta / total : 1,
        doc:
          oc && a.fase === 'ocorrencia'
            ? { chave: oc.key, idx: a.indice + 1, nivel: oc.level, elemento: oc.elemento }
            : null,
      })
    }
    tique()
    const t = setInterval(tique, 200)
    return () => clearInterval(t)
  }, [cena, p.fase, p.indice, p.terminaEm, p.marcas])

  // Quadro e pódio são montados uma vez por fase: remontar a cada tique
  // recriaria geometria e textura dezenas de vezes por segundo.
  useEffect(() => {
    if (p.fase === 'quadro') cena.current?.quadro(ranking(p.agentes))
    if (p.fase === 'fim') cena.current?.podio(ranking(p.agentes))
  }, [cena, p.fase, p.agentes])

  const oc = p.vitrine[p.indice]
  const selaram = p.envios.filter((e) => e.key === oc?.key)
  const aprovados = selaram.filter((e) => e.aprovado === true).length
  const seladas = p.marcas.filter((m) => m === true).length
  const endereco = location.host

  if (!pronta) {
    // sem WebGL o jogo ainda roda; só a sala não aparece
    console.warn('cena 3D indisponível neste navegador')
  }

  const cabecalho = (
    <div className="tv-head">
      <div className="tv-meta">
        {oc && <PilulaNivel nivel={oc.level} />}
        {oc && <PilulaElemento elemento={oc.elemento} />}
        {oc && <span>Ocorrência {p.indice + 1} de {p.vitrine.length}</span>}
      </div>
      <div className="tv-meta">
        <Selo vitrine={p.vitrine} marcas={p.marcas} />
        <span className="mono" style={{ color: 'var(--gold)' }}>{p.codigo}</span>
      </div>
    </div>
  )

  if (p.fase === 'lobby') {
    return (
      <main className="tv">
        <div className="tv-head">
          <Logo />
          <span className="lbl">Projeto Orquídea · API</span>
        </div>
        <div className="tv-lobby">
          <div>
            <div className="tv-join">
              Acesse <span className="url">{endereco}</span>
            </div>
            <div className="tv-code">{p.codigo || '----'}</div>
            <div style={{ marginTop: '2vw' }}>
              <span className="lbl">Selo das Seis Marcas</span>
              <Selo vitrine={p.vitrine} marcas={p.marcas} />
            </div>
          </div>
          <div>
            <div className="tv-count">
              {p.agentes.length} {p.agentes.length === 1 ? 'agente em campo' : 'agentes em campo'}
            </div>
            <div className="bubbles">
              {p.agentes.map((a) => (
                <span key={a.id}>
                  <b className="av">{a.avatar}</b>
                  {a.nick}
                </span>
              ))}
            </div>
          </div>
        </div>
      </main>
    )
  }

  if (p.fase === 'ocorrencia' && oc) {
    return (
      <main className="tv">
        {cabecalho}
        <div className="tv-live">
          <div className="tv-painel">
            <h1 className="tv-q">{oc.title}</h1>
            <div className="tv-story"><Texto texto={oc.story} /></div>
          </div>
          <AmpulhetaTV restante={restante} total={oc.time_min * 60} />
        </div>
        <div>
          <div className="row spread" style={{ fontWeight: 800, fontSize: 'clamp(1.2rem,2.2vw,2rem)', marginBottom: '.8vw' }}>
            <span className="lbl" style={{ fontSize: 'inherit' }}>Arquivos selados</span>
            <span className="mono">{selaram.length} de {p.agentes.length}</span>
          </div>
          <div className="progress">
            <i style={{ width: `${(100 * selaram.length) / Math.max(1, p.agentes.length)}%` }} />
          </div>
          <div className="bubbles" style={{ marginTop: '1.2vw' }}>
            {selaram.map((e) => {
              const a = p.agentes.find((x) => x.id === e.agenteId)
              return (
                <span key={e.agenteId} className="sent">
                  <b className="av">{a?.avatar}</b>
                  {a?.nick}
                </span>
              )
            })}
          </div>
        </div>
      </main>
    )
  }

  if (p.fase === 'parecer' && oc) {
    const total = Math.max(1, selaram.length)
    return (
      <main className="tv">
        {cabecalho}
        <h1 className="tv-q" style={{ maxWidth: 'none' }}>{oc.title}</h1>
        <div className="tv-results">
          <div>
            <div className="tv-big">{Math.round((100 * aprovados) / total)}%</div>
            <div className="lbl" style={{ fontSize: 'clamp(1rem,1.6vw,1.4rem)' }}>selaram a marca</div>
            <div className="split">
              <i className="ok" style={{ width: `${(100 * aprovados) / total}%` }} />
              <i className="no" style={{ width: `${100 - (100 * aprovados) / total}%` }} />
            </div>
            <div className="legend">
              <span style={{ color: 'var(--gold)' }}>{aprovados} selaram</span>
              <span style={{ color: 'var(--crimson-hot)' }}>{selaram.length - aprovados} falharam</span>
            </div>
          </div>
          <div>
            <span className="lbl">Agentes em campo</span>
            <div className="bubbles" style={{ marginTop: '.8vw' }}>
              {selaram.map((e) => {
                const a = p.agentes.find((x) => x.id === e.agenteId)
                return (
                  <span key={e.agenteId} className={e.aprovado ? 'sent' : ''}>
                    <b className="av">{a?.avatar}</b>
                    {a?.nick}
                  </span>
                )
              })}
            </div>
          </div>
        </div>
      </main>
    )
  }

  if (p.fase === 'quadro') {
    return (
      <main className="tv">
        {cabecalho}
        <h1 className="tv-q entra" style={{ maxWidth: 'none', fontSize: 'clamp(1.5rem,2.6vw,2.4rem)' }}>
          Quadro de agentes
        </h1>
      </main>
    )
  }

  return (
    <main className="tv">
      <div className="tv-head">
        <Logo />
        <div className="tv-meta"><Selo vitrine={p.vitrine} marcas={p.marcas} /></div>
      </div>
      <div className="fim">
        <h1 className="tv-q" style={{ maxWidth: 'none' }}>
          {seladas >= 6 ? 'O selo está completo' : `${seladas} de 6 marcas seladas`}
        </h1>
        <p className="fim-txt">
          A Ordem agradece cada agente em campo. As falhas foram corrigidas, os arquivos voltaram a fazer sentido.
        </p>
        <p className="fim-aviso">Mas a Orquídea abriu.<br />O apocalipse está próximo.</p>
      </div>
    </main>
  )
}
