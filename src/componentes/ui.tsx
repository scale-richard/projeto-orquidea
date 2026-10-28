import { alternarMudo, estaMudo } from '../som'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { abrirAmpulheta, type Ampulheta } from '../cenas/mesa'
import type { Marca, Ocorrencia } from '../estado/partida'

/* Peças de interface portadas da v1: mesmo SVG, mesmas classes, mesmas cores. */

export const ELEMENTOS = {
  sangue: { nome: 'Sangue', cor: 'var(--sangue)' },
  morte: { nome: 'Morte', cor: 'var(--morte)' },
  conhecimento: { nome: 'Conhecimento', cor: 'var(--conhecimento)' },
  energia: { nome: 'Energia', cor: 'var(--energia)' },
  medo: { nome: 'Medo', cor: 'var(--medo)' },
  orquidea: { nome: 'Orquídea', cor: 'var(--orquidea)' },
} as const

export const NIVEIS = {
  facil: { label: 'Recruta', mult: '×1', cls: 'lv-facil' },
  medio: { label: 'Agente', mult: '×1,5', cls: 'lv-medio' },
  dificil: { label: 'Investigador', mult: '×2', cls: 'lv-dificil' },
} as const

export const ORDEM_EL = ['conhecimento', 'morte', 'energia', 'sangue', 'medo', 'orquidea'] as const

const SIGILO = (
  <svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 3l14.7 8.5v17L20 37 5.3 28.5v-17z" fill="none" stroke="var(--crimson)" strokeWidth="2" />
    <path d="M20 11.5l8 4.6v9.3l-8 4.6-8-4.6v-9.3z" fill="none" stroke="var(--gold)" strokeWidth="1.4" />
    <circle cx="20" cy="20" r="2.6" fill="var(--crimson-hot)" />
  </svg>
)

export function Logo() {
  return (
    <span className="logo">
      <span className="dot">{SIGILO}</span>
      Projeto Orquídea
    </span>
  )
}

export function PilulaNivel({ nivel, mult = true }: { nivel: keyof typeof NIVEIS; mult?: boolean }) {
  const n = NIVEIS[nivel]
  return <span className={`pill ${n.cls}`}>{n.label}{mult ? ' ' + n.mult : ''}</span>
}

export function PilulaElemento({ elemento }: { elemento: keyof typeof ELEMENTOS }) {
  const e = ELEMENTOS[elemento] ?? ELEMENTOS.medo
  return (
    <span className="el" style={{ ['--el' as string]: e.cor }}>
      <i className="sig" />
      {e.nome}
    </span>
  )
}

/** O selo das seis marcas: uma por ocorrência da trilha, acesa quando selada. */
export function Selo({ vitrine, marcas }: { vitrine: Ocorrencia[]; marcas: Marca[] }) {
  const seis = Array.from({ length: 6 }, (_, i) => ({
    elemento: (vitrine[i]?.elemento ?? ORDEM_EL[i]) as keyof typeof ELEMENTOS,
    selada: marcas[i] === true,
  }))
  return (
    <div className="selo">
      {seis.map((m, i) => {
        const cor = (ELEMENTOS[m.elemento] ?? ELEMENTOS.medo).cor
        return (
          <div key={i} className={`mark ${m.selada ? 'on' : ''}`} style={{ ['--el' as string]: cor }} title={`Marca ${i + 1}`}>
            <svg viewBox="0 0 40 44">
              <path
                d="M20 2l16 9.5v21L20 42 4 32.5v-21z"
                fill={m.selada ? 'currentColor' : 'none'}
                fillOpacity=".14"
                stroke={m.selada ? 'currentColor' : 'rgba(232,224,210,.22)'}
                strokeWidth="2"
                style={{ color: cor }}
              />
            </svg>
            <span>{m.selada ? '✦' : i + 1}</span>
          </div>
        )
      })}
    </div>
  )
}

/**
 * Ampulheta do telão: a mesma peça 3D que fica sobre a mesa, agora grande e no
 * lugar do anel. A areia desce de verdade — o cone de cima encolhe, o monte de
 * baixo cresce e os grãos caem pelo gargalo — e vira vermelha nos últimos 20%.
 */
export function AmpulhetaTV({ restante, total }: { restante: number; total: number }) {
  const caixa = useRef<HTMLDivElement>(null)
  const peca = useRef<Ampulheta | null>(null)

  useEffect(() => {
    peca.current = abrirAmpulheta(caixa.current, 72, 118)
    return () => {
      peca.current?.destruir()
      peca.current = null
    }
  }, [])

  useEffect(() => {
    peca.current?.tempo(total ? Math.max(0, Math.min(1, restante / total)) : 0)
  }, [restante, total])

  const m = Math.floor(restante / 60)
  const s = restante % 60
  return (
    <div className="ampulheta-tv">
      <div className="vidro" ref={caixa} aria-hidden="true" />
      <span className={`conta ${restante <= 30 ? 'low' : ''}`}>
        {String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
      </span>
    </div>
  )
}

const R = 54
const C = 2 * Math.PI * R

/** Cronômetro em anel do telão: o arco vermelho esvazia junto com o tempo. */
export function Anel({ restante, total }: { restante: number; total: number }) {
  const frac = total ? Math.max(0, Math.min(1, restante / total)) : 0
  const m = Math.floor(restante / 60)
  const s = restante % 60
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120">
        <circle className="bgc" cx="60" cy="60" r={R} />
        <circle className="fg" cx="60" cy="60" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
      </svg>
      <span className="num">
        {String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
      </span>
    </div>
  )
}

/** Trechos de uma linha: **negrito** e `código`. */
function linha(texto: string, chave: string | number): ReactNode {
  return texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((pedaco, j) => {
    if (pedaco.startsWith('**')) return <strong key={`${chave}-${j}`}>{pedaco.slice(2, -2)}</strong>
    if (pedaco.startsWith('`')) return <code key={`${chave}-${j}`}>{pedaco.slice(1, -1)}</code>
    return <span key={`${chave}-${j}`}>{pedaco}</span>
  })
}

/**
 * O enunciado vem em markdown de bolso: **negrito**, `código`, lista numerada ou
 * com marcador, e bloco cercado por ``` para mostrar a cara do JSON.
 *
 * O bloco e a lista existem porque enunciado que vira parágrafo corrido não é
 * lido sob relógio: "1. busque a fila 2. devolva os ids" numa linha só é um
 * texto para decifrar, e o agente já tem um bug para decifrar. Um analisador
 * de markdown de verdade resolveria o mesmo problema custando uma dependência
 * e um bundle maior — isto aqui são trinta linhas que o enunciado usa inteiras.
 */
export function Texto({ texto }: { texto: string }): ReactNode {
  const partes = texto.split(/```\n?/)
  return partes.map((parte, p) =>
    // índice ímpar = o que estava entre as cercas
    p % 2
      ? <pre key={p} className="bloco"><code>{parte.replace(/\n$/, '')}</code></pre>
      : parte.split(/\n\s*\n/).filter((b) => b.trim()).map((bloco, i) => {
          const linhas = bloco.split('\n')
          const chave = `${p}-${i}`
          if (linhas.every((l) => /^\s*\d+\.\s+/.test(l)))
            return (
              <ol key={chave}>
                {linhas.map((l, k) => <li key={k}>{linha(l.replace(/^\s*\d+\.\s+/, ''), k)}</li>)}
              </ol>
            )
          if (linhas.every((l) => /^\s*[-•]\s+/.test(l)))
            return (
              <ul key={chave}>
                {linhas.map((l, k) => <li key={k}>{linha(l.replace(/^\s*[-•]\s+/, ''), k)}</li>)}
              </ul>
            )
          return <p key={chave}>{linha(bloco, chave)}</p>
        }),
  )
}

export const PATENTE = (pts: number) =>
  pts >= 6000 ? 'Investigador Paranormal' : pts >= 2500 ? 'Agente' : 'Recruta'


/**
 * Botão de mudo. Fica sempre visível: som numa sala de aula é algo que quem
 * conduz precisa poder cortar em um clique, sem procurar menu.
 */
export function BotaoSom() {
  const [mudo, setMudo] = useState(estaMudo())
  return (
    <button
      className="btn-som"
      onClick={() => setMudo(alternarMudo())}
      title={mudo ? 'Ligar o som' : 'Silenciar'}
      aria-label={mudo ? 'Ligar o som' : 'Silenciar'}
    >
      {mudo ? '🔇' : '🔊'}
    </button>
  )
}
