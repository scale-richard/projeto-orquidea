import { useEffect, useRef, useState } from 'react'
import { ELEMENTOS } from './ui'
import type { Ocorrencia } from '../estado/partida'

/**
 * O briefing que o agente lê ao entrar na operação.
 *
 * Entre digitar o nick e receber a primeira ocorrência havia um corte seco: o
 * aluno ia do formulário direto para um enunciado técnico, sem nada que
 * dissesse onde ele está. Estas três linhas custam quinze segundos e são o que
 * transforma "exercício de API" em "operação".
 *
 * Fecha sozinho quando o host libera a ocorrência — ninguém fica preso no
 * texto enquanto o cronômetro já corre.
 */
export default function Briefing({
  nick,
  avatar,
  total,
  primeira,
  aoFechar,
}: {
  nick: string
  avatar: string
  total: number
  primeira?: Ocorrencia
  aoFechar: () => void
}) {
  const [linha, setLinha] = useState(0)
  const caixa = useRef<HTMLDivElement>(null)

  const elemento = primeira ? ELEMENTOS[primeira.elemento as keyof typeof ELEMENTOS] : null

  const linhas = [
    `Ordo Realitas registrou ${total} ocorrências sem explicação nos últimos dias. O Arquivo está no ar, mas responde errado — e ninguém da célula consegue dizer por quê.`,
    `Você entra como ${nick}. Seu trabalho não é inventar nada: é ler o que a API devolve, achar onde o código mente, e devolver o registro consertado.`,
    primeira && elemento
      ? `A primeira ocorrência traz a marca de ${elemento.nome}. Cada registro selado acende uma das seis marcas do selo. Serafim Vermelho conta que vocês não cheguem às seis.`
      : `Cada registro selado acende uma das seis marcas do selo. Serafim Vermelho conta que vocês não cheguem às seis.`,
  ]

  // Revela uma linha de cada vez: lidas todas de uma vez, ninguém lê nenhuma.
  useEffect(() => {
    if (linha >= linhas.length) return
    const t = setTimeout(() => setLinha((n) => n + 1), linha === 0 ? 400 : 2600)
    return () => clearTimeout(t)
  }, [linha, linhas.length])

  useEffect(() => {
    caixa.current?.focus()
  }, [])

  return (
    <div className="briefing" role="dialog" aria-label="Briefing da operação">
      <div className="folha paper" ref={caixa} tabIndex={-1}>
        <span className="lbl">Ordo Realitas · célula gc-26</span>
        <h1>
          <span className="marca" aria-hidden="true">{avatar}</span> Agente {nick}
        </h1>
        <div className="texto">
          {linhas.slice(0, linha).map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
        <button className="btn" onClick={aoFechar}>
          {linha >= linhas.length ? 'Assumir o posto' : 'Pular'}
        </button>
      </div>
    </div>
  )
}
