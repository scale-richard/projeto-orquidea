import { create } from 'zustand'
import type { Desafio } from '../dados/banco'

/** As mesmas fases que a cena 3D entende — um vocabulário só, sem tradução no meio. */
export type Fase = 'lobby' | 'ocorrencia' | 'parecer' | 'quadro' | 'fim'
export type Marca = true | 'falhou' | null

/**
 * A parte pública da ocorrência: o que telão e aluno precisam ver. Enunciado,
 * código quebrado e exemplos não são segredo — o aluno tem que lê-los. Ficam
 * de fora o `gabarito` e os `casos`, que são o que decide a aprovação.
 */
export type Ocorrencia = {
  key: string
  title: string
  elemento: Desafio['elemento']
  level: Desafio['level']
  time_min: number
  fn: string
  story: string
  broken_code: string
  examples: Desafio['examples']
}

export type Agente = { id: string; nick: string; avatar: string; pontos: number }

export type Envio = {
  agenteId: string
  key: string
  codigo: string
  segundos: number
  aprovado: boolean | null // null = o host ainda não julgou
  pontos: number
  parecer: string
}

export type Partida = {
  codigo: string
  fase: Fase
  indice: number // posição na trilha; -1 no lobby
  marcas: Marca[]
  terminaEm: number | null
  vitrine: Ocorrencia[]
  agentes: Agente[]
  envios: Envio[]
  api: { base: string; token: string } | null
}

const VAZIA: Partida = {
  codigo: '',
  fase: 'lobby',
  indice: -1,
  marcas: [],
  terminaEm: null,
  vitrine: [],
  agentes: [],
  envios: [],
  api: null,
}

const CHAVE = 'orquidea_partida'
/**
 * O dossiê fica numa chave própria, nunca no canal: ele carrega os gabaritos.
 * Persistir é o que permite o host recarregar a aba no meio da aula sem perder
 * a trilha — antes ela só existia em memória.
 */
const CHAVE_DOSSIE = 'orquidea_dossie'
const CANAL = 'orquidea'
const MULTIPLICADOR = { facil: 1, medio: 1.5, dificil: 2 } as const

const semGabarito = (d: Desafio): Ocorrencia => ({
  key: d.key,
  title: d.title,
  elemento: d.elemento,
  level: d.level,
  time_min: d.time_min,
  fn: d.fn,
  story: d.story,
  broken_code: d.broken_code,
  examples: d.examples,
})

/** Mesma regra da v1: base por acertar, bônus por sobrar tempo, vezes a patente. */
export function pontuar(level: Desafio['level'], segundos: number, limiteS: number) {
  const sobra = Math.max(0, 1 - segundos / limiteS)
  return Math.round((1000 + 500 * sobra) * MULTIPLICADOR[level])
}

/**
 * Transporte local: localStorage guarda, BroadcastChannel avisa as outras abas.
 * Host numa aba, telão em outra, alunos em outras — sem servidor. É o que permite
 * ensaiar a aula inteira offline. Quando o Supabase entrar, ele troca só isto.
 *
 * Limite conhecido: o canal é da origem inteira, então em modo local o código
 * enviado por um aluno é legível pelas outras abas. No Supabase isso é fechado
 * por RLS (o aluno só lê o próprio envio) — ver supabase/schema.sql.
 */
const canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CANAL) : null

function ler(): Partida {
  try {
    const cru = localStorage.getItem(CHAVE)
    return cru ? { ...VAZIA, ...JSON.parse(cru) } : VAZIA
  } catch {
    return VAZIA
  }
}

/**
 * Nunca espalhe o store no payload: ele carrega funções (que não atravessam o
 * canal) e a trilha com os gabaritos dentro. Só os campos abaixo saem daqui.
 */
const sóPartida = (e: Partida): Partida => ({
  codigo: e.codigo,
  fase: e.fase,
  indice: e.indice,
  marcas: e.marcas,
  terminaEm: e.terminaEm,
  vitrine: e.vitrine,
  agentes: e.agentes,
  envios: e.envios,
  api: e.api,
})

type Loja = Partida & {
  trilha: Desafio[] // só no navegador do host: contém gabarito
  euId: string | null
  defina: (t: Desafio[], api: { base: string; token: string }) => void
  aplique: (p: Partida) => void
  mute: (f: (p: Partida) => Partida) => void
  entre: (nick: string, avatar: string) => void
  sele: (codigo: string, segundos: number) => void
  avance: () => void
  reinicie: () => void
}

const codigoNovo = () => {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from({ length: 4 }, () => letras[Math.floor(Math.random() * letras.length)]).join('')
}

const EU = 'orquidea_eu'
function meuId() {
  try {
    const guardado = sessionStorage.getItem(EU)
    if (guardado) return guardado
    const novo = crypto.randomUUID()
    sessionStorage.setItem(EU, novo)
    return novo
  } catch {
    return crypto.randomUUID()
  }
}

function lerDossie(): { trilha: Desafio[]; api: { base: string; token: string } | null } {
  try {
    const cru = localStorage.getItem(CHAVE_DOSSIE)
    return cru ? JSON.parse(cru) : { trilha: [], api: null }
  } catch {
    return { trilha: [], api: null }
  }
}

export const usePartida = create<Loja>((set, get) => ({
  ...ler(),
  trilha: lerDossie().trilha,
  euId: null,

  defina: (trilha, api) => {
    set({ trilha })
    try {
      localStorage.setItem(CHAVE_DOSSIE, JSON.stringify({ trilha, api }))
    } catch {
      /* sem espaço: a trilha segue valendo só nesta aba */
    }
    // a api vira parte da partida: o aluno precisa dela para testar o próprio
    // código, e o token já está escrito no enunciado.
    // o código da sala nasce junto com o dossiê: a turma precisa dele para
    // entrar antes da primeira ocorrência, não depois
    get().mute((p) => ({ ...p, api, codigo: p.codigo || codigoNovo() }))
  },

  /** Chegou de outra aba: só reflete, não regrava (senão as abas ecoam entre si). */
  aplique: (p) => set({ ...sóPartida(p), api: p.api ?? get().api }),

  /**
   * Toda escrita relê o estado persistido antes de mudar. Várias abas escrevem
   * na mesma partida (aluno entrando, aluno selando, host julgando) e sem isso
   * a última a gravar apagaria o que as outras acabaram de fazer.
   */
  mute: (f) => {
    const base: Partida = { ...ler(), api: ler().api ?? get().api }
    const p = sóPartida(f(base))
    try {
      localStorage.setItem(CHAVE, JSON.stringify(p))
    } catch {
      /* aba anônima: a partida vive só em memória */
    }
    canal?.postMessage(p)
    set(p)
  },

  entre: (nick, avatar) => {
    const id = meuId()
    set({ euId: id })
    get().mute((p) => {
      if (p.agentes.some((a) => a.id === id)) return p
      return { ...p, agentes: [...p.agentes, { id, nick, avatar, pontos: 0 }] }
    })
  },

  sele: (codigo, segundos) => {
    const id = get().euId ?? meuId()
    get().mute((p) => {
      const oc = p.vitrine[p.indice]
      if (!oc || p.fase !== 'ocorrencia') return p
      if (p.envios.some((e) => e.agenteId === id && e.key === oc.key)) return p // envio único
      return {
        ...p,
        envios: [
          ...p.envios,
          { agenteId: id, key: oc.key, codigo, segundos, aprovado: null, pontos: 0, parecer: '' },
        ],
      }
    })
  },

  avance: () => {
    const e = get()
    const total = e.trilha.length
    if (!total) return

    if (e.fase === 'lobby') {
      return e.mute((p) => ({
        ...p,
        codigo: p.codigo || codigoNovo(),
        fase: 'ocorrencia',
        indice: 0,
        marcas: Array(total).fill(null),
        terminaEm: Date.now() + e.trilha[0]!.time_min * 60_000,
        vitrine: e.trilha.map(semGabarito),
      }))
    }
    if (e.fase === 'ocorrencia') return e.mute((p) => ({ ...p, fase: 'parecer', terminaEm: null }))
    if (e.fase === 'parecer') {
      return e.mute((p) => {
        const oc = p.vitrine[p.indice]
        const desta = p.envios.filter((x) => x.key === oc?.key)
        const marcas = [...p.marcas]
        // a marca sela se alguém da turma resolveu; ninguém resolveu, ela falha
        marcas[p.indice] = desta.some((x) => x.aprovado) ? true : desta.length ? 'falhou' : null
        return { ...p, fase: 'quadro', marcas }
      })
    }
    if (e.fase === 'quadro') {
      const proxima = e.indice + 1
      return e.mute((p) =>
        proxima >= total
          ? { ...p, fase: 'fim', terminaEm: null }
          : {
              ...p,
              fase: 'ocorrencia',
              indice: proxima,
              terminaEm: Date.now() + e.trilha[proxima]!.time_min * 60_000,
            },
      )
    }
  },

  reinicie: () =>
    get().mute(() => ({ ...VAZIA, codigo: codigoNovo(), api: lerDossie().api })),
}))

/** Ranking derivado — nunca guardado, sempre calculado, pra não dessincronizar. */
export const ranking = (agentes: Agente[]) =>
  [...agentes]
    .sort((a, b) => b.pontos - a.pontos || a.nick.localeCompare(b.nick))
    .map((a) => ({ id: a.id, name: a.nick, total: a.pontos, avatar: a.avatar }))

/** Liga a loja às outras abas. Chamar uma vez, no topo de cada tela. */
export function ouvirOutrasAbas() {
  if (!canal) return () => {}
  const aoReceber = (e: MessageEvent<Partida>) => usePartida.getState().aplique(e.data)
  canal.addEventListener('message', aoReceber)
  return () => canal.removeEventListener('message', aoReceber)
}

export const ROTULO_FASE: Record<Fase, string> = {
  lobby: 'Operação aberta',
  ocorrencia: 'Ocorrência em campo',
  parecer: 'Parecer da Ordem',
  quadro: 'Quadro de agentes',
  fim: 'Ritual',
}

export const AVATARES = ['💀','📕','⚡','👁','🕯','🗝','⚰','🦴','🌑','🔮','🐍','🦇','🕷','🃏','🧿','🦉','🧪','🕸','🌙','🗡','⛓','🔥','🎭','🌒']
