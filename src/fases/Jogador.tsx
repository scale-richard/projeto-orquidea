import { useEffect, useRef, useState } from 'react'
import Abertura, { aberturaJaVista } from '../componentes/Abertura'
import Editor from '../componentes/Editor'
import { Logo, PilulaNivel, PilulaElemento, PATENTE, Texto, BotaoSom } from '../componentes/ui'
import { useSala3D } from '../cenas/useSala3D'
import { abrirDossie3D, abrirAmpulheta, type Dossie3D, type Ampulheta } from '../cenas/mesa'
import Briefing from '../componentes/Briefing'
import {
  ligar as ligarSom, ambienteLigar, ambienteDesligar, ambienteTensao,
  somSelo, somAprovado, somReprovado, somAbertura, definirPadrao,
} from '../som'
import { usePartida, ouvirPartida, ranking, AVATARES } from '../estado/partida'
import { runner } from '../runner'
import type { ResultadoExemplo } from '../runner/tipos'
import { aoEsperarCredencial } from '../supabase'

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** Indenta o corpo quando é JSON; se não for, mostra como veio. */
function formatarJson(corpo: string) {
  try {
    return JSON.stringify(JSON.parse(corpo), null, 2)
  } catch {
    return corpo
  }
}

export default function Jogador() {
  const [abrindo, setAbrindo] = useState(() => !aberturaJaVista())
  const p = usePartida()
  const { entre, sele, euId } = usePartida()
  useSala3D('mesa') // a mesa do agente é a mesma sala, de perto

  const [sala, setSala] = useState(() => new URLSearchParams(location.search).get('sala')?.toUpperCase() ?? '')
  const [nick, setNick] = useState('')
  const [recusa, setRecusa] = useState('')
  const [entrando, setEntrando] = useState(false)
  /** O que a fila de credenciais está dizendo, quando há fila. */
  const [espera, setEspera] = useState('')
  useEffect(() => aoEsperarCredencial(setEspera), [])
  const [selando, setSelando] = useState(false)
  // Briefing só no primeiro acesso desta aba: quem recarrega no meio da aula
  // não quer ler a abertura de novo com o tempo correndo.
  const [briefing, setBriefing] = useState(false)
  const veioPeloLink = Boolean(sala) && new URLSearchParams(location.search).has('sala')
  const [avatar, setAvatar] = useState(AVATARES[0]!)
  const [codigo, setCodigo] = useState('')
  const [exemplos, setExemplos] = useState<ResultadoExemplo[]>([])
  const [estado, setEstado] = useState('')
  const [relogio, setRelogio] = useState(0)
  /** Como foi a checagem desta máquina, para o próprio agente ler no saguão. */
  const [checagem, setChecagem] = useState<'checando' | 'pronto' | 'falhou'>('checando')
  const [checagemDetalhe, setChecagemDetalhe] = useState('')

  const caixaDossie = useRef<HTMLDivElement>(null)
  const caixaAmpulheta = useRef<HTMLDivElement>(null)
  const dossie = useRef<Dossie3D | null>(null)
  const ampulheta = useRef<Ampulheta | null>(null)

  useEffect(() => definirPadrao(true), [])

  useEffect(ouvirPartida, [])

  /**
   * Retomar a sala guardada é o que deixa o aluno recarregar a página no meio
   * da ocorrência sem perder nada. Mas quando ele chega por um link que nomeia
   * outra operação, é o link que vale: senão a sala velha no navegador ganha
   * da sala nova no endereço, e o aluno é devolvido a uma operação encerrada
   * sem entender por quê — abrir uma aba anônima "resolvia", que é o sintoma
   * clássico de estado velho mandando mais que a URL.
   */
  useEffect(() => {
    void usePartida.getState().retome(sala || undefined)
  }, [sala])

  const oc = p.vitrine[p.indice]
  const eu = p.agentes.find((a) => a.id === euId)

  /**
   * Checa esta máquina assim que o agente se identifica, ainda no saguão.
   *
   * Duas coisas num passo só. Baixa o Python agora — são doze megabytes, e
   * buscá-los no primeiro clique em "testar evidências" gastava meio minuto do
   * tempo da ocorrência, com o cronômetro correndo. E conta ao host se deu:
   * não há como ensaiar com cinquenta computadores antes da aula, então a
   * checagem mora na versão final e acontece enquanto a turma digita o nick.
   *
   * A ordem importa: Python primeiro, API depois. Se o interpretador não sobe,
   * saber da API não muda nada — e o host precisa da primeira causa, não da
   * segunda.
   */
  useEffect(() => {
    if (!eu || !p.api) return
    const t = usePartida.getState().transporte
    const quem = { id: eu.id, nick: eu.nick }
    let vivo = true
    setChecagem('checando')
    void t.anunciar({ ...quem, estado: 'checando' }).catch(() => {})
    void (async () => {
      let falha = ''
      try {
        await runner.boot()
      } catch {
        falha = 'o Python não carregou nesta máquina'
      }
      if (!falha) {
        try {
          const r = await fetch(`${p.api!.base}/ocorrencias?limite=1`, {
            headers: { authorization: `Bearer ${p.api!.token}` },
          })
          if (!r.ok) falha = `a API respondeu ${r.status}`
        } catch {
          falha = 'a API não respondeu'
        }
      }
      if (!vivo) return
      setChecagem(falha ? 'falhou' : 'pronto')
      setChecagemDetalhe(falha)
      await t
        .anunciar({ ...quem, estado: falha ? 'falhou' : 'pronto', ...(falha ? { detalhe: falha } : {}) })
        .catch(() => {})
    })()
    return () => {
      vivo = false
    }
  }, [eu?.id, p.api?.base])
  const meuEnvio = p.envios.find((e) => e.agenteId === euId && e.key === oc?.key)
  const emCampo = p.fase === 'ocorrencia' && !!oc && !!eu && !meuEnvio

  /**
   * O rascunho fica guardado por ocorrência, neste navegador.
   *
   * Sem isto, um F5 — ou o navegador fechando sozinho — devolvia o agente ao
   * código quebrado original, com o cronômetro correndo e cinco minutos de
   * raciocínio perdidos. Guardar é barato e o prejuízo de não guardar cai todo
   * em cima de quem menos pode pagar por ele no meio de uma prova.
   */
  const chaveRascunho = oc ? `orquidea_rascunho_${p.codigo}_${oc.key}` : ''

  // Rascunho de sala que já acabou não serve a ninguém e ficaria aqui para
  // sempre — numa máquina de laboratório, aula após aula.
  useEffect(() => {
    if (!p.codigo) return
    try {
      const prefixo = `orquidea_rascunho_${p.codigo}_`
      Object.keys(localStorage)
        .filter((k) => k.startsWith('orquidea_rascunho_') && !k.startsWith(prefixo))
        .forEach((k) => localStorage.removeItem(k))
    } catch {
      /* sem armazenamento: nada a limpar */
    }
  }, [p.codigo])

  useEffect(() => {
    if (!oc) {
      setCodigo('')
    } else {
      let guardado: string | null = null
      try {
        guardado = localStorage.getItem(chaveRascunho)
      } catch {
        /* sem armazenamento: começa do código quebrado, como antes */
      }
      setCodigo(guardado ?? oc.broken_code)
    }
    setExemplos([])
    setEstado('')
  }, [oc?.key, chaveRascunho])

  useEffect(() => {
    if (!chaveRascunho || !codigo) return
    const t = setTimeout(() => {
      try {
        localStorage.setItem(chaveRascunho, codigo)
      } catch {
        /* cota cheia: o rascunho vale só em memória */
      }
    }, 400)
    return () => clearTimeout(t)
  }, [codigo, chaveRascunho])

  // relógio do aluno: alimenta o número e a areia da ampulheta
  useEffect(() => {
    const tique = () => {
      const a = usePartida.getState()
      const total = (a.vitrine[a.indice]?.time_min ?? 1) * 60_000
      const falta = a.terminaEm ? Math.max(0, a.terminaEm - Date.now()) : 0
      setRelogio(Math.ceil(falta / 1000))
      ampulheta.current?.tempo(a.fase === 'ocorrencia' ? falta / total : 1)
    }
    // Um tique imediato: esperando o primeiro intervalo, a ocorrência abria
    // marcando 00:00 por meio segundo — o pior número possível de piscar na
    // tela de quem acabou de receber o enunciado.
    tique()
    const t = setInterval(tique, 500)
    return () => clearInterval(t)
  }, [p.terminaEm, p.indice])

  // O ambiente existe enquanto a ocorrência está aberta, e aperta conforme o
  // tempo some. Fora dela, silêncio: o parecer e o quadro têm os próprios sons.
  useEffect(() => {
    if (p.fase !== 'ocorrencia') {
      ambienteDesligar()
      return
    }
    somAbertura()
    ambienteLigar()
    return () => ambienteDesligar()
  }, [p.fase, p.indice])

  useEffect(() => {
    const total = (p.vitrine[p.indice]?.time_min ?? 1) * 60
    if (p.fase === 'ocorrencia' && total) ambienteTensao(1 - relogio / total)
  }, [relogio, p.fase, p.indice, p.vitrine])

  // o veredito do agente: um som para cada desfecho, uma vez só
  const vistoRef = useRef('')
  useEffect(() => {
    if (!meuEnvio || meuEnvio.aprovado === null) return
    const marca = `${meuEnvio.key}|${meuEnvio.aprovado}`
    if (vistoRef.current === marca) return
    vistoRef.current = marca
    if (meuEnvio.aprovado) somAprovado()
    else somReprovado()
  }, [meuEnvio])

  // o dossiê 3D e a ampulheta só existem enquanto a ocorrência está aberta
  useEffect(() => {
    if (!emCampo) return
    dossie.current = abrirDossie3D(caixaDossie.current)
    ampulheta.current = abrirAmpulheta(caixaAmpulheta.current)
    return () => {
      dossie.current?.destruir()
      ampulheta.current?.destruir()
      dossie.current = null
      ampulheta.current = null
    }
  }, [emCampo])

  useEffect(() => {
    if (!emCampo || !oc || !p.api) return
    dossie.current?.desenhar({
      idx: p.indice + 1,
      total: p.vitrine.length,
      nivel: oc.level,
      elementoNome: oc.elemento,
      titulo: oc.title,
      texto: oc.story,
      // O dossiê guarda a base relativa — `/api` —, que é o que faz o mesmo
      // arquivo valer em dev e na Vercel. No papel, porém, o aluno precisa ver
      // o endereço de verdade, senão não sabe para onde está chamando.
      base: new URL(p.api.base, location.origin).href,
      exemplos: oc.examples,
      carimbo: oc.level === 'dificil' ? 'PRIORIDADE MÁXIMA' : 'CONFIDENCIAL',
    })
  }, [emCampo, oc, p.api, p.indice, p.vitrine.length])

  if (abrindo) return <Abertura aoTerminar={() => setAbrindo(false)} />

  /**
   * Máquina que não passou na checagem, dito ao próprio agente.
   *
   * Só a falha aparece aqui. O sucesso quem precisa ver é quem conduz — para o
   * agente, "está tudo bem" é ruído em cima da imersão. A falha é o contrário:
   * em silêncio ele só descobriria no primeiro clique da ocorrência, com o
   * cronômetro correndo, e é ele quem pode levantar a mão ou recarregar.
   *
   * Fica fora das telas porque atravessa todas: no saguão o agente está lendo
   * o briefing, e um aviso escondido atrás dele não é um aviso.
   */
  const avisoMaquina =
    checagem === 'falhou' && p.fase === 'lobby' ? (
      <div className="tarja-maquina">
        Esta máquina tem um problema: {checagemDetalhe}. Avise quem está conduzindo — recarregar a página
        costuma resolver.
      </div>
    ) : null

  // O briefing sai de cena sozinho quando a ocorrência abre: ninguém fica
  // preso lendo a abertura com o cronômetro já correndo.
  if (briefing && eu && p.fase === 'lobby') {
    return (
      <>
        <Briefing
          nick={eu.nick}
          avatar={eu.avatar}
          total={p.vitrine.length}
          primeira={p.vitrine[0]}
          aoFechar={() => setBriefing(false)}
        />
        {avisoMaquina}
      </>
    )
  }

  if (!eu) {
    return (
      <div className="join">
        <form
          className="join-card paper"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!nick.trim() || sala.trim().length < 4 || entrando) return
            setRecusa('')
            // O navegador só libera áudio dentro de um gesto. Este clique é o
            // único garantido antes do jogo começar, então é aqui que o som
            // ganha permissão para existir pelo resto da sessão.
            ligarSom()
            setEntrando(true)
            try {
              const entrou = await entre(sala, nick.trim().slice(0, 24), avatar)
              if (entrou) setBriefing(true)
              else setRecusa('Não encontrei essa operação. Confira o código no telão.')
            } catch (err) {
              // Sem este catch a falha virava promessa rejeitada e o formulário
              // só não reagia — o aluno clica de novo, e de novo, sem nada na
              // tela. Em sala, isso vira "o meu não abre" e ninguém sabe por quê.
              setRecusa(`Não consegui entrar: ${err instanceof Error ? err.message : String(err)}`)
            } finally {
              setEntrando(false)
            }
          }}
        >
          <Logo />
          <h1>Identifique-se, agente</h1>
          <p className="muted">Ordo Realitas · célula gc-26</p>

          {/* Quem chega pelo link da turma já traz o código: pedir de novo só
              dá chance de errar. Quem abre a raiz na mão ainda vê o campo. */}
          {veioPeloLink ? (
            <p className="lbl" style={{ color: 'var(--gold)' }}>Operação {sala}</p>
          ) : (
            <>
              <label htmlFor="sala">Código da operação</label>
              <input
                id="sala"
                className="code-in"
                type="text"
                value={sala}
                onChange={(e) => setSala(e.target.value.toUpperCase().slice(0, 4))}
                maxLength={4}
                autoCapitalize="characters"
                autoComplete="off"
                autoFocus
              />
            </>
          )}

          <label htmlFor="nick">Nome de campo</label>
          <input
            id="nick"
            type="text"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            maxLength={24}
            autoFocus={veioPeloLink}
          />

          <label>Marca</label>
          <div className="avatar-grid">
            {AVATARES.map((a) => (
              <button key={a} type="button" aria-pressed={a === avatar} onClick={() => setAvatar(a)}>{a}</button>
            ))}
          </div>

          <p className="err">{recusa}</p>
          {/* A espera por credencial, enquanto ela existe. Numa turma de
              cinquenta saindo pelo mesmo IP, alguns entram numa fila de alguns
              segundos — e um botão escrito "Entrando…" por trinta segundos, sem
              dizer mais nada, é indistinguível de travado. */}
          {!!espera && <p className="muted">{espera}</p>}
          <button className="btn" type="submit" disabled={entrando}>
            {entrando ? (espera ? 'Na fila…' : 'Entrando…') : 'Entrar na operação'}
          </button>
        </form>
      </div>
    )
  }

  const topo = (
    <header className="p-top">
      <Logo />
      <div className="row">
        <b>{eu.avatar} {eu.nick}</b>
        <span className="pill lv-medio">{eu.pontos} pts</span>
        <BotaoSom />
      </div>
    </header>
  )

  if (!emCampo) {
    const pos = ranking(p.agentes).findIndex((a) => a.id === eu.id) + 1
    let emoji = '⌛'
    let titulo = `Posto assumido, ${eu.nick}`
    let texto = 'Aguarde a liberação da primeira ocorrência. Olhe para o telão.'

    if (meuEnvio && meuEnvio.aprovado === null) {
      // Quem sela primeiro fica sem nada para olhar. O número de selados é a
      // única coisa viva nesse intervalo, e já diz quanto falta da turma.
      const selados = p.envios.filter((e) => e.key === oc?.key).length
      emoji = '⏳'
      titulo = 'Arquivo selado'
      texto =
        selados > 1
          ? `${selados} de ${p.agentes.length} agentes já entregaram. A Ordem dá o parecer quando o tempo fechar — acompanhe pelo telão.`
          : 'Primeiro a entregar. A Ordem dá o parecer quando o tempo fechar — acompanhe pelo telão.'
    } else if (meuEnvio?.aprovado === true) {
      emoji = '✦'
      titulo = `Marca selada: +${meuEnvio.pontos} pts`
      texto = 'Sua correção resistiu a todos os registros.'
    } else if (meuEnvio?.aprovado === false) {
      emoji = '🩸'
      titulo = 'A falha resistiu'
      texto = 'A Ordem encontrou um registro em que seu código não funciona:'
    } else if (p.fase === 'quadro') {
      emoji = eu.avatar
      titulo = `${pos}º no quadro`
      texto = `${PATENTE(eu.pontos)} com ${eu.pontos} pontos. O quadro está subindo no telão.`
    } else if (p.fase === 'fim') {
      emoji = pos === 1 ? '🏆' : pos <= 3 ? '🥇' : '🎉'
      titulo = `${pos}º no quadro final`
      texto = `Encerrou a operação como ${PATENTE(eu.pontos)}, com ${eu.pontos} pontos.`
    }

    return (
      <>
        {topo}
        <div className="hero">
          <div>
            <div className="big-emoji">{emoji}</div>
            <h2>{titulo}</h2>
            <p className="muted">{texto}</p>
            {meuEnvio?.aprovado === false && meuEnvio.parecer && (
              <div className="feedback paper">
                {/* O erro técnico é o que ensina e fica inteiro. O rótulo só
                    o coloca no mundo do jogo, em vez de parecer um crash. */}
                <span className="lbl">Laudo da Ordem</span>
                {meuEnvio.parecer}
              </div>
            )}
            {/* Enquanto a checagem corre, uma linha discreta: o terminal ainda
                não está de pé e o agente não deveria descobrir isso no clique. */}
            {p.fase === 'lobby' && checagem === 'checando' && (
              <p className="muted" style={{ marginTop: 14 }}>
                Preparando o terminal desta máquina…
              </p>
            )}
          </div>
        </div>
        {avisoMaquina}
      </>
    )
  }

  async function testar() {
    if (!p.api || !oc) return
    setEstado(runner.pronto ? 'Rodando as evidências…' : 'Carregando o Python no seu navegador (só na primeira vez)…')
    // Enquanto o Python não sobe, quem fala é o worker: ele sabe se está na
    // primeira tentativa, na segunda ou já buscando por outro caminho.
    runner.aoBootar = (msg) => setEstado(msg)
    const r = await runner.exemplos(codigo, oc.examples, p.api.base, p.api.token)
    runner.aoBootar = null
    setExemplos(r.results)
    // O aviso conta o que foi ajustado para o código compilar. Sem ele o
    // agente não entende por que o arquivo dele "passou a funcionar sozinho",
    // e repete a colagem com caractere invisível na próxima ocorrência.
    setEstado(r.error ?? r.aviso ?? '')
  }

  return (
    <>
      {topo}
      <div className="p-wrap">
        <div className="row spread">
          <div className="row">
            <PilulaNivel nivel={oc!.level} />
            <PilulaElemento elemento={oc!.elemento} />
            <span className="lbl">Ocorrência {p.indice + 1} de {p.vitrine.length}</span>
          </div>
          <div className="row" style={{ gap: 14 }}>
            <div className="hud-ampulheta" ref={caixaAmpulheta} />
            <span className={`timer ${relogio <= 30 ? 'low' : ''}`} style={{ fontSize: '2.2rem' }}>{mmss(relogio)}</span>
          </div>
        </div>

        <h1 className="p-title">{oc!.title}</h1>

        <div className="p-grid">
          <section>
            <div className="dossie3d" ref={caixaDossie} />
            <p className="lbl" style={{ marginTop: 8, opacity: 0.55 }}>Arraste para girar · dois cliques para centralizar</p>
          </section>

          <section>
            <div className="console3d">
              <span className="etiqueta">Terminal da Ordem · Python</span>
              <Editor
                valor={codigo}
                aoMudar={setCodigo}
                semColar
                aoTentarColar={() =>
                  setEstado('Colar está desativado nesta operação. O registro tem que sair das suas mãos.')
                }
              />
            </div>
            <div className="actions">
              <div className="row">
                <button className="btn ghost" onClick={testar}>Testar evidências</button>
                <button className="btn ghost sm" onClick={() => setCodigo(oc!.broken_code)}>Restaurar registro</button>
              </div>
              <button
                className="btn"
                disabled={selando}
                onClick={async () => {
                  setSelando(true)
                  setEstado('')
                  const r = await sele(codigo, Math.max(0, oc!.time_min * 60 - relogio))
                  if (r.ok) somSelo()
                  else setEstado(r.motivo ?? 'Não consegui selar.')
                  setSelando(false)
                }}
              >
                Selar correção
              </button>
            </div>
            {relogio <= 0 && (
              // O relógio zerou, mas quem encerra a ocorrência é quem conduz.
              // Enquanto ela não fecha, o envio ainda entra — vale os pontos
              // base, sem o bônus de tempo. Dizer isso evita o pânico de achar
              // que perdeu a vez.
              <p className="aviso-tempo">
                Tempo esgotado. Você ainda pode selar enquanto a Ordem não
                encerrar a ocorrência — sem o bônus de tempo.
              </p>
            )}
            {/* Quando há recado — colagem recusada, selo que não entrou, ajuste
                de formatação — ele não pode sair no mesmo cinza da dica de
                rodapé, que ninguém lê. */}
            <p className={estado ? 'recado' : 'muted'} style={{ margin: '10px 0 0' }}>
              {estado || 'Teste quantas vezes quiser. O selo é único: depois de enviado, o arquivo vai para análise da Ordem.'}
            </p>
            {!!exemplos.length && (
              <ul className="examples">
                {exemplos.map((r, i) => (
                  <li key={i} className={`ex ${r.ok ? 'ok' : 'no'}`}>
                    <i className="d" />
                    <div>
                      <div>{r.call}</div>
                      <div className="exp">esperado: {r.expected}</div>
                      {!r.ok && <span className="got">obtido: {r.got}</span>}
                      {/* O que a função pediu e o que a API devolveu. É a
                          informação que ele teria no trabalho de verdade: sem
                          ela, "deu 0" não ensina nada; com ela, o 401 em tela
                          explica sozinho por que o total não veio. */}
                      {!!r.chamadas?.length && (
                        <details className="tracado">
                          <summary>
                            resposta da API ({r.chamadas.length}{' '}
                            {r.chamadas.length === 1 ? 'chamada' : 'chamadas'})
                          </summary>
                          {r.chamadas.map((c, j) => (
                            <div className="chamada" key={j}>
                              <div className="linha">
                                <span className={`status s${Math.floor(c.status / 100)}`}>{c.status}</span>
                                <code>{c.url.replace(location.origin, '')}</code>
                              </div>
                              <pre>{formatarJson(c.corpo)}</pre>
                            </div>
                          ))}
                        </details>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!!oc!.story && <div className="story" hidden><Texto texto={oc!.story} /></div>}
          </section>
        </div>
      </div>
    </>
  )
}
