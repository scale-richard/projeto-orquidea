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

/**
 * O CDN público, agora como segunda opção e não como a primeira.
 *
 * Ele volta à mesa porque as duas formas de falhar são opostas: a rede do
 * evento pode bloquear o jsdelivr, e a nossa borda pode devolver 502 num
 * arquivo frio. Nenhuma das duas acontece nas duas ao mesmo tempo, então
 * tentar as duas é estritamente melhor que escolher uma e torcer.
 */
const CDN = 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.mjs'

type Py = { runPython: (c: string) => string; globals: { set: (k: string, v: unknown) => void } }

const avisar = (m: Aviso) => self.postMessage(m)

/**
 * Uma tentativa de subir o Python, de uma fonte, com prazo.
 *
 * O prazo existe porque a falha que vimos em produção não é uma exceção: um
 * dos arquivos vem 502, a biblioteca padrão não instala e o runtime aborta
 * sem nunca resolver a promessa. Sem prazo, o agente fica olhando para uma
 * tela que não vai mudar mais.
 *
 * A consulta no fim da URL é o que garante uma instância nova a cada
 * tentativa: `import()` guarda módulo por URL, e reaproveitar o módulo de um
 * runtime que abortou é tentar a mesma falha de novo.
 */
async function tentar(fonte: string, selo: number, prazoMs: number): Promise<Py> {
  const mod = (await import(/* @vite-ignore */ (selo ? `${fonte}?t=${selo}` : fonte))) as {
    loadPyodide: (o?: { indexURL?: string }) => Promise<Py>
  }
  let estourou: ReturnType<typeof setTimeout>
  const py = await Promise.race([
    mod.loadPyodide({ indexURL: fonte.replace('pyodide.mjs', '') }),
    new Promise<never>((_, rej) => {
      estourou = setTimeout(() => rej(new Error('o Python não terminou de carregar')), prazoMs)
    }),
  ]).finally(() => clearTimeout(estourou!))
  py.runPython(engineFonte)
  return py
}

// Nosso domínio duas vezes — a borda esquenta na segunda — e o CDN por último.
const FONTES: [string, string][] = [
  [PYODIDE, 'Carregando o Python no seu navegador (só na primeira vez)…'],
  [PYODIDE, 'O Python não veio de primeira. Tentando outra vez…'],
  [CDN, 'Ainda não. Buscando o Python por outro caminho…'],
]

const pronto: Promise<Py | null> = (async () => {
  let ultimo = 'não deu'
  for (let i = 0; i < FONTES.length; i++) {
    const [fonte, recado] = FONTES[i]!
    avisar({ type: 'boot', msg: recado })
    try {
      const py = await tentar(fonte, i, 60_000)
      avisar({ type: 'ready' })
      return py
    } catch (err) {
      ultimo = String(err)
    }
  }
  avisar({ type: 'fail', msg: ultimo })
  return null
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
