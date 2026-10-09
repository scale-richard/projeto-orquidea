import { useEffect, useRef, useState } from 'react'
import s from './Abertura.module.css'

/** Uma marca por linha do terminal: o progresso é o selo se fechando, não uma barra. */
const MARCAS = [
  { elemento: 'conhecimento', cor: '#C79A2E', linha: 'conectando ao terminal da ordo realitas' },
  { elemento: 'morte', cor: '#8D93A0', linha: 'autenticando célula gc-26' },
  { elemento: 'energia', cor: '#8A3FD1', linha: 'sincronizando o arquivo da ordem' },
  { elemento: 'sangue', cor: '#A4161A', linha: 'carregando dossiê: projeto orquídea' },
  { elemento: 'medo', cor: '#2E5AAC', linha: 'seis marcas, seis ocorrências' },
  { elemento: 'orquidea', cor: '#D62828', linha: 'anomalia detectada: serafim vermelho' },
] as const

const LADO = 72 // o selo é desenhado pequeno e ampliado: é daí que vem o pixel
const POR_LINHA = 560
const ESPERA_FINAL = 420
const CHAVE = 'orq_abertura'

/** Hexágono de ponta para cima, o mesmo formato do selo da Ordem no telão. */
function hexagono(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
  }
  ctx.closePath()
}

function desenharSelo(ctx: CanvasRenderingContext2D, acesas: number) {
  const c = LADO / 2
  const RAIO_ANEL = 23
  const RAIO_MARCA = 8
  ctx.clearRect(0, 0, LADO, LADO)
  ctx.lineWidth = 1

  const pos = MARCAS.map((_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    return { x: c + Math.cos(a) * RAIO_ANEL, y: c + Math.sin(a) * RAIO_ANEL }
  })

  // feixes da marca acesa para o núcleo — o mesmo gesto do ritual final
  pos.forEach((p, i) => {
    if (i >= acesas) return
    ctx.strokeStyle = MARCAS[i]!.cor + '55'
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(c, c)
    ctx.stroke()
  })

  pos.forEach((p, i) => {
    const acesa = i < acesas
    const cor = MARCAS[i]!.cor
    if (acesa) {
      hexagono(ctx, p.x, p.y, RAIO_MARCA + 2.5)
      ctx.strokeStyle = cor + '2E'
      ctx.stroke()
    }
    hexagono(ctx, p.x, p.y, RAIO_MARCA)
    ctx.fillStyle = acesa ? cor + '3A' : 'rgba(232,224,210,.03)'
    ctx.fill()
    ctx.strokeStyle = acesa ? cor : 'rgba(232,224,210,.16)'
    ctx.stroke()
  })

  // núcleo: só inflama quando as seis marcas estão seladas
  const inteiro = acesas >= MARCAS.length
  if (inteiro) {
    hexagono(ctx, c, c, 11)
    ctx.strokeStyle = '#D6282833'
    ctx.stroke()
  }
  hexagono(ctx, c, c, 7)
  ctx.fillStyle = inteiro ? '#D6282866' : 'rgba(232,224,210,.04)'
  ctx.fill()
  ctx.strokeStyle = inteiro ? '#D62828' : 'rgba(232,224,210,.2)'
  ctx.stroke()
}

export default function Abertura({ aoTerminar }: { aoTerminar: () => void }) {
  const [acesas, setAcesas] = useState(0)
  const [saindo, setSaindo] = useState(false)
  const tela = useRef<HTMLCanvasElement>(null)
  const fim = useRef(aoTerminar)
  fim.current = aoTerminar

  useEffect(() => {
    const parado = matchMedia('(prefers-reduced-motion: reduce)').matches
    const relogios: ReturnType<typeof setTimeout>[] = []

    const encerrar = () => {
      relogios.forEach(clearTimeout)
      setSaindo(true)
      relogios.push(setTimeout(() => fim.current(), 420))
    }

    if (parado) {
      setAcesas(MARCAS.length)
      relogios.push(setTimeout(encerrar, 900))
    } else {
      MARCAS.forEach((_, i) =>
        relogios.push(setTimeout(() => setAcesas(i + 1), i * POR_LINHA)),
      )
      relogios.push(setTimeout(encerrar, MARCAS.length * POR_LINHA + ESPERA_FINAL))
    }

    // quem reabre a tela dez vezes seguidas não quer ver a abertura dez vezes
    const pular = () => encerrar()
    addEventListener('keydown', pular)
    addEventListener('pointerdown', pular)
    return () => {
      relogios.forEach(clearTimeout)
      removeEventListener('keydown', pular)
      removeEventListener('pointerdown', pular)
    }
  }, [])

  useEffect(() => {
    const ctx = tela.current?.getContext('2d')
    if (ctx) desenharSelo(ctx, acesas)
  }, [acesas])

  return (
    <div className={`${s.tela} ${saindo ? s.saindo : ''}`} role="status" aria-label="Abrindo o arquivo da Ordem">
      <div className={s.coluna}>
        <canvas ref={tela} width={LADO} height={LADO} className={s.selo} aria-hidden="true" />
        <p className={s.marca}>Projeto Orquídea</p>
        <div className={s.linhas}>
          {MARCAS.slice(0, acesas).map((m, i) => (
            <div
              key={m.elemento}
              className={`${s.linha} ${i === MARCAS.length - 1 ? s.anomalia : ''}`}
            >
              &gt; {m.linha}
              {i === acesas - 1 && <i className={s.cursor} aria-hidden="true" />}
            </div>
          ))}
        </div>
        <p className={s.pular}>toque para entrar</p>
      </div>
    </div>
  )
}

/**
 * A abertura é uma vez por aba: no meio da aula ninguém quer vê-la de novo.
 * Em dev ela repete a cada reload, senão não dá para trabalhar nela.
 */
export function aberturaJaVista() {
  if (import.meta.env.DEV) return false
  try {
    if (sessionStorage.getItem(CHAVE)) return true
    sessionStorage.setItem(CHAVE, '1')
    return false
  } catch {
    return false
  }
}
