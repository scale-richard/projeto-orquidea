import { create } from 'zustand'

export type Fase = 'lobby' | 'rodando' | 'parecer' | 'quadro' | 'fim'

export type Agente = { id: string; nick: string; avatar: string; pontos: number }

export type Envio = {
  agente_id: string
  desafio_key: string
  codigo: string
  aprovado: boolean
  segundos: number
  pontos: number
}

type Sala = {
  codigo: string | null
  fase: Fase
  desafioKey: string | null
  terminaEm: number | null
  agentes: Agente[]
  envios: Envio[]
  defina: (p: Partial<Sala>) => void
  limpar: () => void
}

const vazio = {
  codigo: null,
  fase: 'lobby' as Fase,
  desafioKey: null,
  terminaEm: null,
  agentes: [],
  envios: [],
}

export const useSala = create<Sala>((set) => ({
  ...vazio,
  defina: (p) => set(p),
  limpar: () => set(vazio),
}))

/** Ranking derivado — nunca guardado, sempre calculado, pra não dessincronizar. */
export function ranking(agentes: Agente[]) {
  return [...agentes].sort((a, b) => b.pontos - a.pontos || a.nick.localeCompare(b.nick))
}
