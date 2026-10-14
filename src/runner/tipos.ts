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

/** Uma chamada que a função do agente fez à API, com o que voltou. */
export type Chamada = { url: string; status: number; corpo: string }

export type ResultadoExemplo = {
  call: string
  expected: string
  got: string
  ok: boolean
  chamadas?: Chamada[]
}
export type Exemplos = {
  results: ResultadoExemplo[]
  error?: string
  /** O que foi ajustado no código para ele compilar (colagem, tabulação). */
  aviso?: string
}

export type Pedido =
  | { id: number; op: 'validate'; code: string; payload: Spec }
  | { id: number; op: 'examples'; code: string; payload: { tests: unknown[]; base: string; token: string } }

export type Aviso =
  | { type: 'ready' }
  | { type: 'fail'; msg: string }
  /** Em que pé está o carregamento do Python — o que o agente lê na tela. */
  | { type: 'boot'; msg: string }
  | { type: 'result'; id: number; data: unknown }
