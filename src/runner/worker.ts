/// <reference lib="webworker" />
import engineFonte from './engine.py?raw'
import type { Pedido, Aviso } from './tipos'

/**
 * O Python vem do nosso próprio domínio, servido junto com o site.
 *
 * Buscá-lo no cdn.jsdelivr.net ao vivo punha a aula nas mãos de uma rede que
 * não é nossa: são 12 MB por agente, cinquenta ao mesmo tempo, e um firewall
 * corporativo que bloqueie o CDN derruba tudo sem nada do nosso lado estar
 * errado. O build já trouxe os arquivos (scripts/baixa-pyodide.mjs).
 */
const PYODIDE = new URL('/pyodide/pyodide.mjs', self.location.origin).href

type Py = { runPython: (c: string) => string; globals: { set: (k: string, v: unknown) => void } }

const avisar = (m: Aviso) => self.postMessage(m)

const pronto: Promise<Py | null> = (async () => {
  try {
    const { loadPyodide } = (await import(/* @vite-ignore */ PYODIDE)) as {
      loadPyodide: (o?: { indexURL?: string }) => Promise<Py>
    }
    const py = await loadPyodide({ indexURL: PYODIDE.replace('pyodide.mjs', '') })
    py.runPython(engineFonte)
    avisar({ type: 'ready' })
    return py
  } catch (err) {
    avisar({ type: 'fail', msg: String(err) })
    return null
  }
})()

self.onmessage = async (e: MessageEvent<Pedido>) => {
  const py = await pronto
  const { id, op, code, payload } = e.data
  if (!py) {
    avisar({ type: 'result', id, data: { ok: false, feedback: 'Python não carregou.', results: [] } })
    return
  }
  try {
    py.globals.set('ARG_CODE', code)
    py.globals.set('ARG_JSON', JSON.stringify(payload))
    const fn = op === 'validate' ? 'validar' : 'run_examples'
    avisar({ type: 'result', id, data: JSON.parse(py.runPython(`${fn}(ARG_CODE, ARG_JSON)`)) })
  } catch (err) {
    avisar({
      type: 'result',
      id,
      data: { ok: false, results: [], feedback: 'Falha interna na validação: ' + String(err).slice(0, 300) },
    })
  }
}
