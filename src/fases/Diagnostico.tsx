import { useCallback, useEffect, useState } from 'react'
import { lerBanco, trilha, reservas, type Banco } from '../dados/banco'
import { runner } from '../runner'

type Linha = { chave: string; titulo: string; estado: 'espera' | 'ok' | 'falha'; detalhe: string }

const COR = { espera: 'var(--bone-2)', ok: '#6FBF73', falha: 'var(--crimson-hot)' }
const MARCA = { espera: '·', ok: '✓', falha: '✕' }

/**
 * Prova de fumaça da pilha inteira: Vite -> worker de módulo -> Pyodide ->
 * engine.py -> /api -> api/ordem.js. Roda o gabarito de cada ocorrência contra
 * a API e confere os exemplos. Sai quando as telas de verdade entrarem.
 *
 * Em dev o dossiê vem de /src/dados/; em produção ele não é servido (contém os
 * gabaritos), então cai no seletor de arquivo — o mesmo caminho que o host usa.
 */
export default function Diagnostico() {
  const [banco, setBanco] = useState<Banco | null>(null)
  const [erro, setErro] = useState('')
  const [py, setPy] = useState('')
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [precisaArquivo, setPrecisaArquivo] = useState(false)

  const rodar = useCallback(async (b: Banco) => {
    setBanco(b)
    setLinhas(b.desafios.map((d) => ({ chave: d.key, titulo: d.title, estado: 'espera', detalhe: '' })))
    setPy('carregando Pyodide…')
    try {
      await runner.boot()
    } catch (e) {
      setPy('Pyodide não carregou: ' + String(e))
      return
    }
    setPy('Pyodide pronto')
    for (const d of b.desafios) {
      const r = await runner.exemplos(d.gabarito, d.examples, b.api.base, b.api.token)
      const bons = r.results.filter((x) => x.ok).length
      setLinhas((ls) =>
        ls.map((l) =>
          l.chave === d.key
            ? {
                ...l,
                estado: bons === d.examples.length ? 'ok' : 'falha',
                detalhe: `${bons}/${d.examples.length} exemplos` + (r.error ? ` · ${r.error}` : ''),
              }
            : l,
        ),
      )
    }
  }, [])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const resp = await fetch('/src/dados/desafios.json')
        if (!resp.ok) throw new Error('não servido')
        const b = lerBanco(await resp.json())
        if (vivo) await rodar(b)
      } catch {
        if (vivo) setPrecisaArquivo(true)
      }
    })()
    return () => {
      vivo = false
    }
  }, [rodar])

  async function aoEscolher(f: File | undefined) {
    if (!f) return
    try {
      setPrecisaArquivo(false)
      await rodar(lerBanco(JSON.parse(await f.text())))
    } catch (e) {
      setErro(String(e))
      setPrecisaArquivo(true)
    }
  }

  return (
    <div style={{ height: '100%', overflow: 'auto', padding: '32px clamp(16px, 5vw, 64px)' }}>
      <h1 style={{ fontFamily: 'var(--title)', color: 'var(--gold)', letterSpacing: '.06em', margin: '0 0 4px' }}>
        Projeto Orquídea
      </h1>
      <p style={{ fontFamily: 'var(--label)', letterSpacing: '.18em', color: 'var(--bone-2)', margin: '0 0 28px' }}>
        DIAGNÓSTICO DA PILHA — v2
      </p>

      {erro && <p style={{ color: 'var(--crimson-hot)', fontFamily: 'var(--mono)' }}>{erro}</p>}

      {precisaArquivo && (
        <p style={{ fontFamily: 'var(--mono)', fontSize: 14, lineHeight: 1.8 }}>
          O dossiê não é servido aqui (ele contém os gabaritos). Carregue o{' '}
          <code>src/dados/desafios.json</code>:<br />
          <input type="file" accept="application/json" onChange={(e) => aoEscolher(e.target.files?.[0])} />
        </p>
      )}

      <ul
        style={{
          listStyle: 'none',
          padding: 0,
          margin: '0 0 28px',
          fontFamily: 'var(--mono)',
          fontSize: 14,
          lineHeight: 1.9,
        }}
      >
        <li>
          dossiê validado pelo Zod:{' '}
          {banco ? `${banco.desafios.length} ocorrências, versão ${banco.versao}` : '…'}
        </li>
        <li>trilha do dia 28: {banco ? trilha(banco).map((d) => d.key).join(' ') : '…'}</li>
        <li>reserva: {banco ? reservas(banco).map((d) => d.key).join(' ') : '…'}</li>
        <li>{py}</li>
      </ul>

      <table style={{ borderCollapse: 'collapse', fontFamily: 'var(--mono)', fontSize: 14, width: '100%', maxWidth: 760 }}>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.chave} style={{ borderTop: '1px solid #2a2429' }}>
              <td style={{ padding: '8px 12px 8px 0', color: COR[l.estado], width: 24 }}>{MARCA[l.estado]}</td>
              <td style={{ padding: '8px 16px 8px 0', color: 'var(--gold)' }}>{l.chave}</td>
              <td style={{ padding: '8px 16px 8px 0' }}>{l.titulo}</td>
              <td style={{ padding: '8px 0', color: 'var(--bone-2)' }}>{l.detalhe}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
