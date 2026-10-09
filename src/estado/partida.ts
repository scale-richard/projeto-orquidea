import { create } from 'zustand'
import type { Desafio } from '../dados/banco'

/** As mesmas fases que a cena 3D entende — um vocabulário só, sem tradução no meio. */
export type Fase = 'lobby' | 'ocorrencia' | 'parecer' | 'quadro' | 'fim'

export type Marca = true | 'falhou' | null

/** O que o telão precisa mostrar. Sem gabarito: isto trafega entre abas. */
export type Ocorrencia = {
  key: string
  title: string
  elemento: Desafio['elemento']
  level: Desafio['level']
  time_min: number
}

export type Partida = {
  codigo: string
  fase: Fase
  indice: number // posição na trilha; -1 no lobby
  marcas: Marca[]
  terminaEm: number | null
  vitrine: Ocorrencia[]
}

const semGabarito = (d: Desafio): Ocorrencia => ({
  key: d.key,
  title: d.title,
  elemento: d.elemento,
  level: d.level,
  time_min: d.time_min,
})

const VAZIA: Partida = { codigo: '', fase: 'lobby', indice: -1, marcas: [], terminaEm: null, vitrine: [] }
const CHAVE = 'orquidea_partida'
const CANAL = 'orquidea'

/**
 * Transporte local: localStorage guarda, BroadcastChannel avisa as outras abas.
 * O host numa aba e o telão em outra enxergam a mesma partida sem servidor —
 * é o que permite ensaiar a aula inteira offline. Quando o Supabase entrar,
 * ele troca este transporte e o resto do app não muda.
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

function gravar(p: Partida) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(p))
  } catch {
    /* aba anônima: a partida vive só em memória */
  }
  canal?.postMessage(p)
}

type Loja = Partida & {
  trilha: Desafio[]
  defina: (t: Desafio[]) => void
  aplique: (p: Partida) => void
  avance: () => void
  reinicie: () => void
}

/**
 * Nunca espalhe o store no payload: ele carrega funções (que não atravessam o
 * BroadcastChannel) e a trilha com os gabaritos dentro. Só os campos abaixo saem daqui.
 */
const sóPartida = (e: Loja | Partida): Partida => ({
  codigo: e.codigo,
  fase: e.fase,
  indice: e.indice,
  marcas: e.marcas,
  terminaEm: e.terminaEm,
  vitrine: e.vitrine,
})

const codigoNovo = () => {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from({ length: 4 }, () => letras[Math.floor(Math.random() * letras.length)]).join('')
}

export const usePartida = create<Loja>((set, get) => ({
  ...ler(),
  trilha: [],

  defina: (trilha) => set({ trilha }),

  /** Chegou de outra aba: só reflete, não regrava (senão as abas ecoam entre si). */
  aplique: (p) => set(sóPartida(p)),

  avance: () => {
    const e = get()
    const total = e.trilha.length
    if (!total) return

    let p: Partida

    if (e.fase === 'lobby') {
      p = {
        codigo: e.codigo || codigoNovo(),
        fase: 'ocorrencia',
        indice: 0,
        marcas: Array(total).fill(null),
        terminaEm: Date.now() + e.trilha[0]!.time_min * 60_000,
        vitrine: e.trilha.map(semGabarito),
      }
    } else if (e.fase === 'ocorrencia') {
      p = { ...sóPartida(e), fase: 'parecer', terminaEm: null }
    } else if (e.fase === 'parecer') {
      // sem envios ainda: a marca sela para a cena poder ser conduzida inteira.
      // quando a validação entrar, quem decide é o resultado da turma.
      const marcas = [...e.marcas]
      marcas[e.indice] = true
      p = { ...sóPartida(e), fase: 'quadro', marcas }
    } else if (e.fase === 'quadro') {
      const proxima = e.indice + 1
      p =
        proxima >= total
          ? { ...sóPartida(e), fase: 'fim', indice: total - 1, terminaEm: null }
          : {
              ...sóPartida(e),
              fase: 'ocorrencia',
              indice: proxima,
              terminaEm: Date.now() + e.trilha[proxima]!.time_min * 60_000,
            }
    } else {
      return // 'fim' é o fim; reiniciar é explícito
    }

    set(p)
    gravar(p)
  },

  reinicie: () => {
    const p = { ...VAZIA, codigo: codigoNovo() }
    set(p)
    gravar(p)
  },
}))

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
