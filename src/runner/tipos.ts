export type Spec = {
  modo: 'api'
  fn: string
  gabarito: string
  casos: unknown[]
  limites: Record<string, number>
  intervalo_s: number
  base: string
  token: string
}

export type Veredito = {
  ok: boolean
  feedback: string
  caso?: number
  timeout?: boolean
  loadFailed?: boolean
  error?: string
}

export type ResultadoExemplo = { call: string; expected: string; got: string; ok: boolean }
export type Exemplos = { results: ResultadoExemplo[]; error?: string }

export type Pedido =
  | { id: number; op: 'validate'; code: string; payload: Spec }
  | { id: number; op: 'examples'; code: string; payload: { tests: unknown[]; base: string; token: string } }

export type Aviso =
  | { type: 'ready' }
  | { type: 'fail'; msg: string }
  | { type: 'result'; id: number; data: unknown }
