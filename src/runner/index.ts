import type { Spec, Veredito, Exemplos, Aviso } from './tipos'

const FALHA_LOAD =
  'Não foi possível carregar o Python neste navegador. Confira a internet (a rede pode bloquear cdn.jsdelivr.net) e tente de novo.'

type Pendente = { id: number; res: (v: unknown) => void; t: ReturnType<typeof setTimeout> }

/**
 * Um worker por aba, uma execução por vez (fila). Reiniciar o worker é a única
 * forma de matar um `while True:` do aluno, então o timeout derruba e sobe de novo.
 */
class Runner {
  private w: Worker | null = null
  private boot_: Promise<void> | null = null
  private pend: Pendente | null = null
  private fila: Promise<unknown> = Promise.resolve()
  pronto = false

  private reset() {
    try {
      this.w?.terminate()
    } catch {
      /* worker já morto */
    }
    this.w = null
    this.boot_ = null
    this.pronto = false
  }

  boot(): Promise<void> {
    if (this.boot_) return this.boot_
    const w = (this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }))
    this.boot_ = new Promise<void>((res, rej) => {
      const limite = setTimeout(() => rej(new Error('timeout')), 90_000)
      w.addEventListener('message', (e: MessageEvent<Aviso>) => {
        const m = e.data
        if (m.type === 'ready') {
          clearTimeout(limite)
          this.pronto = true
          res()
        } else if (m.type === 'fail') {
          clearTimeout(limite)
          rej(new Error(m.msg))
        } else if (m.type === 'result' && this.pend?.id === m.id) {
          const p = this.pend
          this.pend = null
          clearTimeout(p.t)
          p.res(m.data)
        }
      })
      w.addEventListener('error', (err) => {
        clearTimeout(limite)
        rej(err)
      })
    }).catch((err) => {
      if (this.w === w) this.reset()
      throw err
    })
    return this.boot_
  }

  private run<T>(op: 'validate' | 'examples', code: string, payload: unknown, ms: number, aoFalhar: T): Promise<T> {
    const job = async (): Promise<T> => {
      try {
        await this.boot()
      } catch {
        return aoFalhar
      }
      return new Promise<T>((res) => {
        const id = Math.random()
        const t = setTimeout(() => {
          this.pend = null
          this.reset()
          res({
            ok: false,
            timeout: true,
            results: [],
            feedback: 'O código demorou demais para responder (loop infinito?).',
          } as T)
          this.boot().catch(() => {})
        }, ms)
        this.pend = { id, res: res as (v: unknown) => void, t }
        this.w!.postMessage({ id, op, code, payload })
      })
    }
    const p = this.fila.then(job, job)
    this.fila = p.catch(() => {})
    return p as Promise<T>
  }

  validar(code: string, spec: Spec, ms = 45_000) {
    return this.run<Veredito>('validate', code, spec, ms, { ok: false, loadFailed: true, feedback: FALHA_LOAD })
  }

  exemplos(code: string, tests: unknown[], base: string, token: string, ms = 30_000) {
    return this.run<Exemplos>('examples', code, { tests, base, token }, ms, { results: [], error: FALHA_LOAD })
  }
}

export const runner = new Runner()
export { FALHA_LOAD }
