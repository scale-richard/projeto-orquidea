import { create } from 'zustand'
import type { Desafio } from '../dados/banco'
import type { Transporte, Veredito } from './transporte'
import { transporteLocal } from './transporte-local'
import { transporteSupabase } from './transporte-supabase'
import { DEMO, temSupabase } from '../supabase'

/**
 * Qual transporte conduz a partida.
 *
 * Com Supabase configurado, é ele — é o único que faz a sala existir entre
 * máquinas. Sem as variáveis de ambiente, ou com `?demo` na URL, cai no local:
 * serve para ensaiar a aula inteira sozinho, em abas do mesmo navegador, sem
 * depender de rede.
 */
export const transporteEscolhido: Transporte =
  temSupabase && !DEMO ? transporteSupabase : transporteLocal

/** As mesmas fases que a cena 3D entende — um vocabulário só, sem tradução no meio. */
export type Fase = 'lobby' | 'ocorrencia' | 'parecer' | 'quadro' | 'fim'
export type Marca = true | 'falhou' | null

/**
 * A parte pública da ocorrência. Enunciado, código quebrado e exemplos não são
 * segredo — o aluno tem que lê-los. Ficam de fora o `gabarito` e os `casos`,
 * que são o que decide a aprovação: esses nunca saem do navegador do host.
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

export const VAZIA: Partida = {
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

/**
 * Transforma o que o banco atira em uma frase legível.
 *
 * O PostgREST não erra com `Error`: erra com `{message, code, hint}`. Passar
 * isso por `String()` dava "[object Object]" na tela do host, que é pior que
 * não dizer nada — parece defeito nosso e não diz o que tentar.
 */
function motivo(err: unknown): string {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object') {
    const e = err as { message?: string; code?: string; hint?: string }
    const partes = [e.message, e.code && `código ${e.code}`, e.hint].filter(Boolean)
    if (partes.length) return partes.join(' — ')
  }
  const texto = String(err)
  return texto === '[object Object]' ? 'o servidor recusou sem dizer por quê' : texto
}

const CHAVE_DOSSIE = 'orquidea_dossie'
const MULTIPLICADOR = { facil: 1, medio: 1.5, dificil: 2 } as const

export const semGabarito = (d: Desafio): Ocorrencia => ({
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

/**
 * A ocorrência ainda fechada: só o que o telão precisa para desenhar o selo e
 * dizer "3 de 6". O enunciado, o código quebrado e os exemplos entram quando o
 * host libera — antes disso não existem fora do navegador dele.
 */
export const talao = (d: Desafio): Ocorrencia => ({
  key: d.key,
  title: '',
  elemento: d.elemento,
  level: d.level,
  time_min: d.time_min,
  fn: '',
  story: '',
  broken_code: '',
  examples: [],
})

/** Mesma regra da v1: base por acertar, bônus por sobrar tempo, vezes a patente. */
export function pontuar(level: Desafio['level'], segundos: number, limiteS: number) {
  const sobra = Math.max(0, 1 - segundos / limiteS)
  return Math.round((1000 + 500 * sobra) * MULTIPLICADOR[level])
}

export function codigoNovo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  return Array.from({ length: 4 }, () => letras[Math.floor(Math.random() * letras.length)]).join('')
}

const EU = 'orquidea_eu'
export function meuId() {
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

/**
 * O dossiê fica numa chave própria, nunca no transporte: ele carrega os
 * gabaritos. Persistir é o que permite o host recarregar a aba no meio da aula
 * sem perder a trilha.
 */
function lerDossie(): { trilha: Desafio[]; api: { base: string; token: string } | null } {
  try {
    const cru = localStorage.getItem(CHAVE_DOSSIE)
    return cru ? JSON.parse(cru) : { trilha: [], api: null }
  } catch {
    return { trilha: [], api: null }
  }
}

type Loja = Partida & {
  trilha: Desafio[] // só no navegador do host: contém gabarito
  euId: string | null
  transporte: Transporte
  erroRede: string

  defina: (t: Desafio[], api: { base: string; token: string }) => Promise<void>
  tenteDeNovo: () => Promise<void>
  entre: (codigo: string, nick: string, avatar: string) => Promise<boolean>
  retome: (codigoPedido?: string) => Promise<void>
  espelhe: (codigo: string) => Promise<void>
  sele: (codigo: string, segundos: number) => Promise<{ ok: boolean; motivo?: string }>
  julgue: (desafioKey: string, v: Veredito[]) => Promise<void>
  avance: () => Promise<void>
  reinicie: () => Promise<void>
  troqueDossie: () => Promise<void>
  aplique: (p: Partida) => void
}

export const usePartida = create<Loja>((set, get) => ({
  ...VAZIA,
  trilha: lerDossie().trilha,
  euId: null,
  transporte: transporteEscolhido,
  erroRede: '',

  // A sala vazia chega quando a operação foi encerrada. O euId precisa cair
  // junto: mantido, o aluno continuaria "sendo" um agente de uma sala que não
  // existe mais, e a tela não voltaria para a identificação.
  aplique: (p) => set(p.codigo ? p : { ...p, euId: null }),

  /**
   * Abre a sala com o dossiê carregado.
   *
   * A falha aqui é a mais cara da aula: sem sala não há link, e o que a tela
   * mostrava era um "----" calado. Aconteceu uma vez em dez ensaios contra o
   * Supabase — rede, sessão anônima, qualquer coisa. Com a turma esperando, o
   * host precisa ler o motivo e ter um botão, não adivinhar.
   */
  defina: async (trilha, api) => {
    set({ trilha, erroRede: '' })
    try {
      localStorage.setItem(CHAVE_DOSSIE, JSON.stringify({ trilha, api }))
    } catch {
      /* sem espaço: a trilha segue valendo só nesta aba */
    }
    try {
      set(await get().transporte.abrirSala(trilha.map(talao), api))
    } catch (err) {
      set({ erroRede: `Não abriu a sala: ${motivo(err)}` })
    }
  },

  /** Tenta abrir a sala outra vez com o dossiê que já está neste navegador. */
  tenteDeNovo: async () => {
    const { trilha, api } = get()
    const guardado = lerDossie()
    const alvo = api ?? guardado.api
    if (!trilha.length || !alvo) return
    await get().defina(trilha, alvo)
  },

  entre: async (codigo, nick, avatar) => {
    const t = get().transporte
    const p = await t.entrarNaSala(codigo.trim().toUpperCase(), nick, avatar)
    if (!p) return false
    set({ ...p, euId: await t.identidade() })
    return true
  },

  retome: async (codigoPedido) => {
    const t = get().transporte
    const p = await t.retomar(codigoPedido)
    if (p) set({ ...p, euId: await t.identidade() })
    else set({ ...VAZIA, euId: null })
  },

  espelhe: async (codigo) => {
    const t = get().transporte
    const p = (await t.retomar(codigo)) ?? (await t.espelhar(codigo))
    if (p) set({ ...p, euId: null })
  },

  sele: async (codigo, segundos) => {
    const e = get()
    const oc = e.vitrine[e.indice]
    if (!oc || e.fase !== 'ocorrencia') {
      return { ok: false, motivo: 'A ocorrência não está aberta.' }
    }
    try {
      return await e.transporte.selar(oc.key, codigo, segundos)
    } catch (err) {
      return { ok: false, motivo: motivo(err) }
    }
  },

  julgue: async (desafioKey, vereditos) => {
    await get().transporte.julgar(desafioKey, vereditos)
  },

  avance: async () => {
    const e = get()
    const total = e.vitrine.length
    if (!total) return
    const t = e.transporte

    if (e.fase === 'lobby') {
      return t.mudarFase({
        fase: 'ocorrencia',
        indice: 0,
        terminaEm: Date.now() + e.vitrine[0]!.time_min * 60_000,
        marcas: Array(total).fill(null),
        revelar: e.trilha[0] ? semGabarito(e.trilha[0]) : undefined,
      })
    }
    if (e.fase === 'ocorrencia') {
      return t.mudarFase({ fase: 'parecer', indice: e.indice, terminaEm: null, marcas: e.marcas })
    }
    if (e.fase === 'parecer') {
      const oc = e.vitrine[e.indice]
      const desta = e.envios.filter((x) => x.key === oc?.key)
      // Envio ainda sem parecer significa que o julgamento não voltou do banco.
      // Sem esta checagem, avançar nesse instante lia todo mundo como reprovado
      // e carimbava 'falhou' numa ocorrência que a turma tinha resolvido — no
      // telão, na frente de todos. A tela do host trava o botão enquanto isso
      // acontece; aqui é o cinto de segurança.
      const pendente = desta.some((x) => x.aprovado === null)
      const marcas = [...e.marcas]
      // a marca sela se alguém da turma resolveu; ninguém resolveu, ela falha
      marcas[e.indice] = desta.some((x) => x.aprovado)
        ? true
        : desta.length && !pendente
          ? 'falhou'
          : (e.marcas[e.indice] ?? null)
      return t.mudarFase({ fase: 'quadro', indice: e.indice, terminaEm: null, marcas })
    }
    if (e.fase === 'quadro') {
      const proxima = e.indice + 1
      return proxima >= total
        ? t.mudarFase({ fase: 'fim', indice: e.indice, terminaEm: null, marcas: e.marcas })
        : t.mudarFase({
            fase: 'ocorrencia',
            indice: proxima,
            terminaEm: Date.now() + e.vitrine[proxima]!.time_min * 60_000,
            marcas: e.marcas,
            revelar: e.trilha[proxima] ? semGabarito(e.trilha[proxima]) : undefined,
          })
    }
  },

  /**
   * Abandona a sala atual e abre outra com o mesmo dossiê.
   *
   * O transporte só sabe abandonar; abrir é com a loja, que é quem tem a
   * trilha. Enquanto reiniciar era só abandonar, o online ficava num limbo: o
   * dossiê continuava na tela, o código virava "----" e nada acontecia mais.
   */
  reinicie: async () => {
    const { transporte, trilha, api } = get()
    await transporte.novaSala()
    set({ ...VAZIA, trilha, api, erroRede: '' })
    if (!trilha.length || !api) return
    try {
      set(await transporte.abrirSala(trilha.map(talao), api))
    } catch (err) {
      set({ erroRede: `Não abriu a sala nova: ${motivo(err)}` })
    }
  },

  /** Esquece o dossiê deste navegador e volta ao seletor de arquivo. */
  troqueDossie: async () => {
    await get().transporte.novaSala()
    try {
      localStorage.removeItem(CHAVE_DOSSIE)
    } catch {
      /* nada a limpar */
    }
    set({ ...VAZIA, trilha: [] })
  },
}))

/** Liga a loja ao transporte. Chamar uma vez, no topo de cada tela. */
export function ouvirPartida() {
  const { transporte, aplique } = usePartida.getState()
  return transporte.ouvir((p) => aplique(p))
}

/** Ranking derivado — nunca guardado, sempre calculado, pra não dessincronizar. */
export const ranking = (agentes: Agente[]) =>
  [...agentes]
    .sort((a, b) => b.pontos - a.pontos || a.nick.localeCompare(b.nick))
    .map((a) => ({ id: a.id, name: a.nick, total: a.pontos, avatar: a.avatar }))

export const ROTULO_FASE: Record<Fase, string> = {
  lobby: 'Operação aberta',
  ocorrencia: 'Ocorrência em campo',
  parecer: 'Parecer da Ordem',
  quadro: 'Quadro de agentes',
  fim: 'Ritual',
}

export const AVATARES = ['💀','📕','⚡','👁','🕯','🗝','⚰','🦴','🌑','🔮','🐍','🦇','🕷','🃏','🧿','🦉','🧪','🕸','🌙','🗡','⛓','🔥','🎭','🌒']
