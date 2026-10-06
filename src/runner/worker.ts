/// <reference lib="webworker" />
import engineFonte from './engine.py?raw'
import type { Pedido, Aviso } from './tipos'

const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.mjs'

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
