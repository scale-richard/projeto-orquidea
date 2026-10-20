import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { lerBanco, trilha as sóTrilha } from '../dados/banco'
import { usePartida, ouvirPartida, ROTULO_FASE, pontuar, ranking, transporteEscolhido } from '../estado/partida'
import { Logo, PilulaNivel, PilulaElemento, BotaoSom } from '../componentes/ui'
import { runner } from '../runner'
import type { Spec } from '../runner/tipos'
import type { Anuncio } from '../estado/transporte'

const NO_AR = transporteEscolhido.nome === 'supabase'

const PROXIMO: Record<string, string> = {
  lobby: 'Liberar ocorrência 1',
  ocorrencia: 'Encerrar o tempo',
  parecer: 'Mostrar o quadro',
  quadro: 'Seguir',
  fim: '—',
}

/**
 * Um endereço com o texto inteiro à vista e um botão que copia.
 *
 * O texto fica visível de propósito: numa sala sem área de transferência
 * compartilhada — ou quando o navegador recusa a permissão — ainda dá para ler
 * e digitar. Um botão sozinho não tem plano B.
 */
function Endereco({ rotulo, dica, url, acao }: { rotulo: string; dica: string; url: string; acao?: ReactNode }) {
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="endereco">
      <span className="lbl">{rotulo}</span>
      <code title={url}>{url}</code>
      <span className="muted">{dica}</span>
      <span className="row">
        <button
          className="btn soft sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setCopiado(true)
              setTimeout(() => setCopiado(false), 2000)
            } catch {
              // sem permissão: o endereço já está escrito aí ao lado
            }
          }}
        >
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
        {acao}
      </span>
    </div>
  )
}

export default function Host() {
  const p = usePartida()
  const { defina, avance, reinicie, troqueDossie, julgue, trilha, api, erroRede, tenteDeNovo } =
    usePartida()
  const [erro, setErro] = useState('')
  const [julgando, setJulgando] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  /** O que as máquinas da turma estão dizendo sobre si mesmas. */
  const [anuncios, setAnuncios] = useState<Anuncio[]>([])

  useEffect(() => usePartida.getState().transporte.ouvirPresenca(setAnuncios), [])
  // Contador só para reentrar no efeito quando uma apuração termina: envios que
  // chegaram enquanto ela rodava são recusados pelo guard de "em curso", e sem
  // isto ninguém voltaria para buscá-los.
  const [ciclo, setCiclo] = useState(0)
  const emCurso = useRef(false)
  // Vereditos já apurados e ainda não publicados, por ocorrência e agente.
  const apurados = useRef(new Map<string, { agenteId: string; aprovado: boolean; parecer: string; pontos: number }>())
  const montado = useRef(true)
  // O StrictMode desmonta e remonta: sem reerguer a flag aqui, ela ficava
  // falsa para sempre e a tela parava de mostrar o andamento do julgamento.
  useEffect(() => {
    montado.current = true
    return () => {
      montado.current = false
    }
  }, [])

  useEffect(ouvirPartida, [])
  useEffect(() => {
    void usePartida.getState().retome()
  }, [])

  const carregar = useCallback(
    async (bruto: unknown) => {
      try {
        const b = lerBanco(bruto)
        setErro('')
        // `defina` é assíncrono: sem o await, uma falha ao abrir a sala virava
        // promessa rejeitada e este catch nunca via nada. A trilha aparecia na
        // tela — ela é gravada antes — e o código da sala ficava em "----", sem
        // uma linha de erro em lugar nenhum.
        await defina(sóTrilha(b), b.api)
      } catch (e) {
        setErro(`não consegui abrir a sala: ${e instanceof Error ? e.message : String(e)}`)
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
        // Em produção o dossiê não é publicado, e o SPA responde index.html com
        // status 200 para qualquer caminho. Sem conferir o tipo, o JSON.parse
        // engasgaria no HTML e a tela abriria com um erro em vez do seletor.
        if (!(r.headers.get('content-type') ?? '').includes('json')) return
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

  /**
   * A apuração ainda não terminou de voltar do banco.
   *
   * Entre gravar os pareceres e recebê-los de volta pelo Realtime passam
   * algumas centenas de milissegundos. Avançar nesse intervalo lê a turma
   * inteira como não julgada e carimba 'falhou' numa ocorrência que foi
   * resolvida — no telão, na frente de todos. Aconteceu em três das seis
   * ocorrências de um ensaio automatizado, que clica mais rápido que gente.
   *
   * A trava fica aqui, e não só no botão, porque o passador de slides manda
   * espaço sem olhar para a tela.
   */
  const apurandoAinda =
    p.fase === 'parecer' &&
    (!!julgando ||
      p.envios.some((e) => e.key === p.vitrine[p.indice]?.key && e.aprovado === null))

  const seguir = useCallback(() => {
    if (apurandoAinda) return
    void avance()
  }, [apurandoAinda, avance])

  // O passador de slides manda seta e espaço: é com ele que a aula é conduzida.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== ' ') return
      if (e.target instanceof HTMLElement && /input|textarea/i.test(e.target.tagName)) return
      e.preventDefault()
      seguir()
    }
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
  }, [seguir])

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
   *
   * Julga durante a ocorrência, não só no fim: quem selou aos dois minutos é
   * avaliado enquanto o resto da turma ainda trabalha, e quando o cronômetro
   * zera sobram poucos. Com cinquenta agentes, é a diferença entre a apuração
   * ser um instante e ser uma pausa na aula.
   */
  useEffect(() => {
    if ((p.fase !== 'parecer' && p.fase !== 'ocorrencia') || !api || emCurso.current) return
    const d = trilha[p.indice]
    if (!d) return

    const prontos = apurados.current
    const pendentes = p.envios.filter(
      (e) => e.key === d.key && e.aprovado === null && !prontos.has(`${d.key}|${e.agenteId}`),
    )
    const faltaPublicar = p.fase === 'parecer' && p.envios.some((e) => e.key === d.key && e.aprovado === null)
    if (!pendentes.length && !faltaPublicar) return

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
        for (let i = 0; i < pendentes.length; i++) {
          const env = pendentes[i]!
          if (montado.current) setJulgando(`apurando ${i + 1}/${pendentes.length}`)
          const v = await runner.validar(env.codigo, spec)
          prontos.set(`${d.key}|${env.agenteId}`, {
            agenteId: env.agenteId,
            aprovado: v.ok,
            parecer: v.feedback,
            pontos: v.ok ? pontuar(d.level, env.segundos, limiteS) : 0,
          })
        }

        // Publica só no parecer. Apurado durante a ocorrência, o veredito
        // chegaria ao agente antes da hora e o pódio subiria no telão no meio
        // do tempo — a virada que faz a dinâmica funcionar iria junto.
        //
        // A fase vem da loja agora, não da closure: a apuração leva segundos
        // (o Pyodide carrega na primeira), e se o host encerrar nesse meio o
        // `p.fase` capturado aqui ainda diz 'ocorrencia'. O veredito ficava
        // apurado e nunca publicado, e a nova entrada do efeito desistia no
        // guard de "em curso" — a turma inteira travada em "Arquivo selado".
        if (usePartida.getState().fase === 'parecer') {
          const desta = [...prontos.entries()]
            .filter(([k]) => k.startsWith(`${d.key}|`))
            .map(([, v]) => v)
          if (desta.length) await julgue(d.key, desta)
        }
      } catch (e) {
        if (montado.current) setErro('falha ao julgar: ' + String(e))
      } finally {
        emCurso.current = false
        if (montado.current) {
          setJulgando('')
          setCiclo((n) => n + 1)
        }
      }
    })()
    // Sem cleanup que cancele: a escrita é idempotente e o resultado vale
    // mesmo se o componente re-renderizou no meio da apuração.
  }, [p.fase, p.indice, p.envios, trilha, api, julgue, ciclo])

  const origem = location.origin

  // Só conta quem está na sala agora: anúncio de agente que saiu não deve
  // inflar nem derrubar a conta que o host usa para decidir se libera.
  const naSala = anuncios.filter((a) => p.agentes.some((x) => x.id === a.id))
  const prontos = naSala.filter((a) => a.estado === 'pronto')
  const checando = naSala.filter((a) => a.estado === 'checando')
  const falharam = naSala.filter((a) => a.estado === 'falhou')
  const calados = p.agentes.filter((x) => !naSala.some((a) => a.id === x.id))

  const oc = p.vitrine[p.indice]
  const desta = p.envios.filter((e) => e.key === oc?.key)
  const aprovados = desta.filter((e) => e.aprovado === true).length

  return (
    <div className="h-page">
      <header className="h-top">
        <div className="row">
          <Logo />
          <span className="room-code">{p.codigo || '----'}</span>
          {/* Sala que não abriu precisa dizer por que, aqui, ao lado do código
              que ficou em branco — e dar o botão em vez de pedir um F5. */}
          {!!erroRede && !p.codigo && (
            <span className="recado" style={{ margin: 0 }}>
              {erroRede}{' '}
              <button className="btn soft sm" onClick={() => void tenteDeNovo()}>
                Tentar de novo
              </button>
            </span>
          )}
        </div>
        <div className="row">
          {/* Qual transporte está conduzindo. Local e online abrem telas idênticas,
              e descobrir a diferença com a turma na sala é tarde demais. */}
          <span className="lbl" style={{ color: NO_AR ? 'var(--gold)' : 'var(--crimson-hot)' }}>
            {NO_AR ? 'ONLINE' : 'LOCAL — SÓ ESTE NAVEGADOR'}
          </span>
          <BotaoSom />
          <span className="lbl">{p.agentes.length} {p.agentes.length === 1 ? 'agente' : 'agentes'}</span>
          {julgando && <span className="lbl" style={{ color: 'var(--gold)' }}>{julgando}</span>}
          {/* Trocar o dossiê é o caminho para carregar um arquivo novo: a trilha
              fica guardada neste navegador, então sem isto o seletor nunca volta. */}
          {!!trilha.length && (
            <button className="btn ghost sm" onClick={troqueDossie}>Trocar dossiê</button>
          )}
          {/* Abrir outra sala apaga a atual, com os pontos dentro. Com a turma
              em campo isso pede dois cliques — um deslize aqui custa a aula. */}
          <button
            className="btn danger sm"
            onClick={() => {
              if (p.agentes.length && !confirmando) {
                setConfirmando(true)
                setTimeout(() => setConfirmando(false), 4000)
                return
              }
              setConfirmando(false)
              void reinicie()
            }}
          >
            {confirmando ? `Apagar ${p.agentes.length} e recomeçar?` : 'Nova sala'}
          </button>
        </div>
      </header>

      {erro && <p className="err" style={{ padding: '12px 22px' }}>{erro}</p>}

      {/* Os três endereços da operação, sempre à mão: um vai pro projetor, um
          vai pro chat da turma, e o código é o que você fala em voz alta
          quando alguém perde o link. Procurar isso no meio da aula é o tipo de
          atrito que custa cinco minutos de turma. */}
      {p.codigo && (
        <section className="enderecos">
          <Endereco
            rotulo="Telão"
            dica="abra numa janela e jogue no projetor"
            url={`${origem}/telao/${p.codigo}`}
            acao={
              <a className="btn soft sm" href={`/telao/${p.codigo}`} target="_blank" rel="noopener">
                Abrir
              </a>
            }
          />
          <Endereco
            rotulo="Link da turma"
            dica="já leva o código; o agente só escolhe nick"
            url={`${origem}/?sala=${p.codigo}`}
          />
          <div className="endereco">
            <span className="lbl">Código</span>
            <strong className="room-code grande">{p.codigo}</strong>
            <span className="muted">para quem perder o link, em {origem}</span>
          </div>
        </section>
      )}

      {!trilha.length ? (
        <div className="hero">
          <div>
            <h2>Carregue o dossiê</h2>
            <p className="muted">
              As ocorrências e seus gabaritos ficam só neste navegador. Selecione o arquivo <b>desafios.json</b>.
            </p>
            <p>
              <input
                type="file"
                accept="application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  if (f) carregar(JSON.parse(await f.text()))
                }}
              />
            </p>
          </div>
        </div>
      ) : (
        <div className="h-grid">
          <aside>
            <span className="lbl">Dossiê</span>
            <ol className="trail">
              {trilha.map((d, i) => {
                const marca = p.marcas[i]
                const corrente = i === p.indice && p.fase !== 'lobby'
                const classe = marca ? 'done' : corrente ? 'current' : i === p.indice + 1 ? 'next' : ''
                return (
                  <li key={d.key} className={classe}>
                    <span className="n">{marca === true ? '✦' : marca === 'falhou' ? '✕' : i + 1}</span>
                    <div>
                      <div className="t">{d.title}</div>
                      <PilulaElemento elemento={d.elemento} />
                    </div>
                    <PilulaNivel nivel={d.level} mult={false} />
                  </li>
                )
              })}
            </ol>
          </aside>

          <main className="stage">
            <div className="stage-main">
              <div>
                <span className="lbl">Agora</span>
                <h2>{ROTULO_FASE[p.fase]}</h2>
                {oc && <p className="muted">{oc.title}</p>}
              </div>
              {p.fase !== 'fim' && (
                <div className="row">
                  <button className="btn xl" onClick={seguir} disabled={apurandoAinda}>
                    {apurandoAinda ? 'Apurando…' : PROXIMO[p.fase]}
                  </button>
                  <span className="muted">
                    <span className="kbd">→</span> ou <span className="kbd">espaço</span>
                  </span>
                </div>
              )}
            </div>

            <div className="stats">
              <div className="stat"><span className="lbl">Agentes</span><b>{p.agentes.length}</b></div>
              <div className="stat"><span className="lbl">Selaram</span><b>{desta.length}</b></div>
              <div className="stat"><span className="lbl">Aprovados</span><b>{aprovados}</b></div>
              <div className="stat"><span className="lbl">Marcas</span><b>{p.marcas.filter((m) => m === true).length}/6</b></div>
            </div>

            {/*
              A checagem das máquinas, no saguão.

              É o único ensaio possível com os computadores da turma: eles só
              existem na aula. Enquanto os agentes digitam o nick, cada máquina
              baixa o Python e bate na API, e aqui aparece quantas passaram —
              com nome e motivo das que não. Depois de liberada a primeira
              ocorrência isto sai da tela: já não há o que fazer com a
              informação, e o espaço vale mais para a apuração.
            */}
            {p.fase === 'lobby' && !!p.agentes.length && (
              <div className="card">
                <span className="lbl">Máquinas da turma</span>
                <p className="muted" style={{ margin: '6px 0 0' }}>
                  <b style={{ color: prontos.length === p.agentes.length ? 'var(--gold)' : undefined }}>
                    {prontos.length} de {p.agentes.length}
                  </b>{' '}
                  {/* A concordância segue o total, não o acerto: "1 de 3
                      máquina pronta" é o tipo de detalhe que faz a tela
                      parecer feita às pressas. */}
                  {p.agentes.length === 1 ? 'máquina pronta' : 'máquinas prontas'}
                  {!!checando.length && ` · ${checando.length} checando`}
                  {!!falharam.length && ` · ${falharam.length} com problema`}
                </p>
                {!!falharam.length && (
                  <ul className="falhas">
                    {falharam.map((a) => (
                      <li key={a.id}>
                        <b>{p.agentes.find((x) => x.id === a.id)?.nick ?? a.nick}</b> — {a.detalhe ?? 'não deu'}
                      </li>
                    ))}
                  </ul>
                )}
                {!falharam.length && !checando.length && prontos.length === p.agentes.length && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    Todas rodaram Python e alcançaram a API. Pode liberar.
                  </p>
                )}
                {/* Agente que entrou e não anunciou nada: aba velha, ou presença
                    que não subiu. Não é problema da máquina dele, mas quem
                    conduz precisa saber que a conta não fecha. */}
                {!!calados.length && (
                  <p className="muted" style={{ margin: '6px 0 0' }}>
                    {calados.length} sem resposta ({calados.map((a) => a.nick).join(', ')}) — pedir para recarregar o
                    link.
                  </p>
                )}
              </div>
            )}

            {p.fase !== 'lobby' && !!desta.length && (
              <div className="card">
                <span className="lbl">Arquivos recebidos</span>
                <table className="subs">
                  <thead>
                    <tr><th>Agente</th><th>Parecer</th><th>Pontos</th></tr>
                  </thead>
                  <tbody>
                    {desta.map((e) => {
                      const a = p.agentes.find((x) => x.id === e.agenteId)
                      const st = e.aprovado === null ? 'pending' : e.aprovado ? 'passed' : 'failed'
                      return (
                        <tr key={e.agenteId}>
                          <td>{a?.avatar} {a?.nick ?? e.agenteId.slice(0, 6)}</td>
                          <td>
                            <span className={`st ${st}`}>
                              {e.aprovado === null ? 'em análise' : e.aprovado ? 'selou' : 'falhou'}
                            </span>
                            {e.parecer && (
                              <details>
                                <summary>ver código e parecer</summary>
                                <p className="muted">{e.parecer}</p>
                                <pre>{e.codigo}</pre>
                              </details>
                            )}
                          </td>
                          <td className="mono">{e.aprovado ? '+' + e.pontos : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {!!p.agentes.length && (
              <div className="card">
                <span className="lbl">Quadro</span>
                <div className="chips" style={{ marginTop: 10 }}>
                  {ranking(p.agentes).map((a, i) => (
                    <span className="chip" key={a.id}>
                      {i + 1}. {a.avatar} {a.name} · <b className="mono">{a.total}</b>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  )
}
