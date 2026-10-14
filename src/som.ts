/**
 * Som do Projeto Orquídea, sintetizado na hora.
 *
 * Nada de arquivo: a trilha e os efeitos são gerados por osciladores e ruído
 * filtrado. Isso resolve três coisas de uma vez — não há faixa de terceiro
 * para licenciar, não há megabytes para a turma baixar numa rede de evento, e
 * o ambiente pode responder ao jogo (fica mais tenso no fim do tempo) em vez
 * de ser um loop indiferente.
 *
 * O navegador só libera áudio depois de um gesto, então nada toca antes de
 * alguém clicar. `ligar()` é chamado no clique de entrada.
 */

const CHAVE = 'orquidea_som'

let ctx: AudioContext | null = null
let mestre: GainNode | null = null
let ambiente: { parar: () => void; tensao: (v: number) => void } | null = null

let mudo = false

/**
 * Define o padrão da tela, respeitando a escolha de quem já mexeu no botão.
 *
 * O telão tem uma caixa de som para a sala inteira e nasce com som. A tela do
 * agente nasce muda: cinquenta notebooks tocando a mesma trilha ambiente na
 * mesma sala viram barulho, não clima. Quem estiver de fone liga em um clique.
 */
export function definirPadrao(mudoPorPadrao: boolean) {
  let guardado: string | null = null
  try {
    guardado = localStorage.getItem(CHAVE)
  } catch {
    /* sem armazenamento: vale o padrão da tela */
  }
  mudo = guardado ? guardado === 'mudo' : mudoPorPadrao
  if (mestre && ctx) mestre.gain.setTargetAtTime(mudo ? 0 : 0.9, ctx.currentTime, 0.1)
}

export const estaMudo = () => mudo

export function alternarMudo(): boolean {
  mudo = !mudo
  try {
    localStorage.setItem(CHAVE, mudo ? 'mudo' : 'som')
  } catch {
    /* sem persistência: vale só nesta aba */
  }
  if (mestre && ctx) mestre.gain.setTargetAtTime(mudo ? 0 : 0.9, ctx.currentTime, 0.1)
  return mudo
}

/** Abre o contexto de áudio. Só funciona dentro de um gesto do usuário. */
export function ligar() {
  if (ctx) {
    void ctx.resume()
    return
  }
  try {
    ctx = new AudioContext()
  } catch {
    return
  }
  mestre = ctx.createGain()
  mestre.gain.value = mudo ? 0 : 0.9
  mestre.connect(ctx.destination)
}

/** Ruído rosa-ish: base de quase tudo que soa a "sala velha" aqui. */
function ruido(c: AudioContext, segundos: number) {
  const n = Math.floor(c.sampleRate * segundos)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  let b0 = 0
  for (let i = 0; i < n; i++) {
    const branco = Math.random() * 2 - 1
    b0 = 0.99 * b0 + 0.01 * branco
    d[i] = b0 * 3 + branco * 0.3
  }
  const fonte = c.createBufferSource()
  fonte.buffer = buf
  return fonte
}

type Nota = {
  hz: number
  tipo?: OscillatorType
  inicio?: number
  dur?: number
  vol?: number
  hzFinal?: number
}

function tocar(notas: Nota[]) {
  if (!ctx || !mestre || mudo) return
  const c = ctx
  const t0 = c.currentTime
  for (const n of notas) {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = n.tipo ?? 'sine'
    const ini = t0 + (n.inicio ?? 0)
    const dur = n.dur ?? 0.3
    o.frequency.setValueAtTime(n.hz, ini)
    if (n.hzFinal) o.frequency.exponentialRampToValueAtTime(n.hzFinal, ini + dur)
    const vol = n.vol ?? 0.2
    g.gain.setValueAtTime(0.0001, ini)
    g.gain.exponentialRampToValueAtTime(vol, ini + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, ini + dur)
    o.connect(g).connect(mestre)
    o.start(ini)
    o.stop(ini + dur + 0.05)
  }
}

function baque(vol = 0.5, corte = 1400) {
  if (!ctx || !mestre || mudo) return
  const c = ctx
  const f = ruido(c, 0.5)
  const filtro = c.createBiquadFilter()
  filtro.type = 'lowpass'
  filtro.frequency.value = corte
  const g = c.createGain()
  g.gain.setValueAtTime(vol, c.currentTime)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.45)
  f.connect(filtro).connect(g).connect(mestre)
  f.start()
}

/** Carimbo batendo no papel: o momento em que o agente entrega o registro. */
export const somSelo = () => {
  baque(0.6, 900)
  tocar([{ hz: 150, hzFinal: 60, dur: 0.22, tipo: 'triangle', vol: 0.3 }])
}

/** Aprovado: terça maior ascendente, curta, sem fanfarra. */
export const somAprovado = () =>
  tocar([
    { hz: 392, dur: 0.5, vol: 0.16, tipo: 'triangle' },
    { hz: 587.33, inicio: 0.09, dur: 0.6, vol: 0.14, tipo: 'triangle' },
    { hz: 783.99, inicio: 0.18, dur: 0.75, vol: 0.1, tipo: 'sine' },
  ])

/** Reprovado: segunda menor, grave. Decepção, não punição. */
export const somReprovado = () => {
  tocar([
    { hz: 196, dur: 0.75, vol: 0.18, tipo: 'triangle' },
    { hz: 185, inicio: 0.06, dur: 0.85, vol: 0.14, tipo: 'sine' },
  ])
  baque(0.25, 500)
}

/** Marca acendendo no telão. */
export const somMarca = () =>
  tocar([
    { hz: 523.25, dur: 1.1, vol: 0.12, tipo: 'sine' },
    { hz: 1046.5, inicio: 0.04, dur: 1.4, vol: 0.07, tipo: 'sine' },
    { hz: 1568, inicio: 0.1, dur: 1.6, vol: 0.04, tipo: 'sine' },
  ])

/** Ocorrência liberada: o sino que abre o tempo. */
export const somAbertura = () => {
  baque(0.4, 700)
  tocar([
    { hz: 110, dur: 1.6, vol: 0.2, tipo: 'sine' },
    { hz: 164.81, inicio: 0.05, dur: 1.5, vol: 0.12, tipo: 'triangle' },
  ])
}

/**
 * Ambiente: duas vozes graves desafinadas de propósito, mais um sopro de
 * ruído. A desafinação pequena cria o batimento lento que dá a sensação de
 * sala sem ar; `tensao` sobe o brilho e o batimento conforme o tempo acaba.
 */
export function ambienteLigar() {
  if (!ctx || !mestre || ambiente || mudo) return
  const c = ctx
  const saida = c.createGain()
  saida.gain.value = 0.0001
  saida.gain.exponentialRampToValueAtTime(0.1, c.currentTime + 4)
  saida.connect(mestre)

  const vozes = [55, 55.4, 82.5].map((hz) => {
    const o = c.createOscillator()
    o.type = 'sine'
    o.frequency.value = hz
    const g = c.createGain()
    g.gain.value = hz > 60 ? 0.25 : 0.5
    o.connect(g).connect(saida)
    o.start()
    return { o, g }
  })

  const sopro = ruido(c, 8)
  sopro.loop = true
  const passa = c.createBiquadFilter()
  passa.type = 'bandpass'
  passa.frequency.value = 420
  passa.Q.value = 0.7
  const gSopro = c.createGain()
  gSopro.gain.value = 0.05
  sopro.connect(passa).connect(gSopro).connect(saida)
  sopro.start()

  ambiente = {
    parar: () => {
      saida.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.5)
      setTimeout(() => {
        vozes.forEach((v) => v.o.stop())
        sopro.stop()
      }, 1700)
      ambiente = null
    },
    tensao: (v: number) => {
      // v vai de 0 (começo do tempo) a 1 (acabando)
      passa.frequency.setTargetAtTime(420 + v * 900, c.currentTime, 1.5)
      vozes[1]!.o.frequency.setTargetAtTime(55.4 + v * 1.6, c.currentTime, 1.5)
      saida.gain.setTargetAtTime(0.1 + v * 0.07, c.currentTime, 1.5)
    },
  }
}

export const ambienteDesligar = () => ambiente?.parar()
export const ambienteTensao = (v: number) => ambiente?.tensao(Math.max(0, Math.min(1, v)))
