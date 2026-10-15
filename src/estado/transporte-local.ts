import type { Transporte, Anuncio } from './transporte'
import type { Partida } from './partida'
import { VAZIA, codigoNovo, meuId } from './partida'

const CHAVE = 'orquidea_partida'
const CANAL = 'orquidea'

const canal = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CANAL) : null
const canalPresenca =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(`${CANAL}-presenca`) : null

const ouvintesPresenca = new Set<(l: Anuncio[]) => void>()
const presentes = new Map<string, Anuncio>()

/**
 * Os ouvintes desta aba. O BroadcastChannel não ecoa para quem postou, então
 * sem isto a aba que escreve fica com o estado velho — o host mudava a fase e
 * continuava vendo a anterior. O Realtime do Supabase devolve a própria
 * escrita, então notificar aqui também deixa os dois transportes iguais.
 */
const ouvintes = new Set<(p: Partida) => void>()

function ler(): Partida {
  try {
    const cru = localStorage.getItem(CHAVE)
    return cru ? { ...VAZIA, ...(JSON.parse(cru) as Partida) } : { ...VAZIA }
  } catch {
    return { ...VAZIA }
  }
}

/**
 * Relê antes de escrever: várias abas mexem na mesma partida (aluno entrando,
 * aluno selando, host julgando) e sem isso a última a gravar apagaria o que as
 * outras acabaram de fazer.
 */
function gravar(muda: (p: Partida) => Partida): Partida {
  const p = muda(ler())
  try {
    localStorage.setItem(CHAVE, JSON.stringify(p))
  } catch {
    /* aba anônima: a partida vive só em memória */
  }
  canal?.postMessage(p)
  ouvintes.forEach((ao) => ao(p))
  return p
}

/**
 * Ensaio sem servidor: host, telão e alunos em abas do mesmo navegador.
 *
 * Limite conhecido: o canal é da origem inteira, então aqui o código de um
 * aluno é legível pelas outras abas. No Supabase isso é fechado por RLS.
 */
export const transporteLocal: Transporte = {
  nome: 'local',

  async abrirSala(vitrine, api) {
    return gravar((p) => ({
      ...p,
      codigo: p.codigo || codigoNovo(),
      vitrine,
      api,
      marcas: p.marcas.length ? p.marcas : Array(vitrine.length).fill(null),
    }))
  },

  async entrarNaSala(_codigo, nick, avatar) {
    const id = meuId()
    return gravar((p) =>
      p.agentes.some((a) => a.id === id)
        ? p
        : { ...p, agentes: [...p.agentes, { id, nick, avatar, pontos: 0 }] },
    )
  },

  async retomar(codigoPedido) {
    const p = ler()
    if (!p.codigo) return null
    if (codigoPedido && p.codigo !== codigoPedido.toUpperCase()) return null
    return p
  },

  async mudarFase({ fase, indice, terminaEm, marcas, revelar }) {
    gravar((p) => {
      const vitrine = revelar ? p.vitrine.map((o, i) => (i === indice ? revelar : o)) : p.vitrine
      return { ...p, fase, indice, terminaEm, marcas, vitrine }
    })
  },

  async selar(desafioKey, codigo, segundos) {
    const id = meuId()
    const antes = ler().envios.length
    gravar((p) =>
      p.envios.some((e) => e.agenteId === id && e.key === desafioKey)
        ? p // envio único
        : {
            ...p,
            envios: [
              ...p.envios,
              { agenteId: id, key: desafioKey, codigo, segundos, aprovado: null, pontos: 0, parecer: '' },
            ],
          },
    )
    return { ok: true, motivo: ler().envios.length === antes ? 'Você já selou esta ocorrência.' : undefined }
  },

  async julgar(desafioKey, vereditos) {
    const porAgente = new Map(vereditos.map((v) => [v.agenteId, v]))
    gravar((p) => ({
      ...p,
      envios: p.envios.map((e) => {
        const v = e.key === desafioKey ? porAgente.get(e.agenteId) : undefined
        return v ? { ...e, aprovado: v.aprovado, pontos: v.pontos, parecer: v.parecer } : e
      }),
      agentes: p.agentes.map((a) => {
        const v = porAgente.get(a.id)
        return v ? { ...a, pontos: a.pontos + v.pontos } : a
      }),
    }))
  },

  // Só abandona, igual ao online: quem reabre é a loja, que tem a trilha.
  async novaSala() {
    gravar(() => ({ ...VAZIA }))
  },

  // Sem servidor só existe uma sala, e ela está neste navegador.
  async espelhar(codigo) {
    return this.retomar(codigo)
  },

  async identidade() {
    return meuId()
  },

  ouvir(aoMudar) {
    ouvintes.add(aoMudar)
    const deOutraAba = (e: MessageEvent<Partida>) => aoMudar(e.data)
    canal?.addEventListener('message', deOutraAba)
    return () => {
      ouvintes.delete(aoMudar)
      canal?.removeEventListener('message', deOutraAba)
    }
  },

  // Sem servidor a checagem anda por um canal próprio entre as abas. Serve para
  // ensaiar a tela do saguão sozinho, com o mesmo comportamento do online.
  async anunciar(a) {
    presentes.set(a.id, a)
    canalPresenca?.postMessage(a)
    ouvintesPresenca.forEach((ao) => ao([...presentes.values()]))
  },

  ouvirPresenca(aoMudar) {
    ouvintesPresenca.add(aoMudar)
    const deOutraAba = (e: MessageEvent<Anuncio>) => {
      presentes.set(e.data.id, e.data)
      aoMudar([...presentes.values()])
    }
    canalPresenca?.addEventListener('message', deOutraAba)
    aoMudar([...presentes.values()])
    return () => {
      ouvintesPresenca.delete(aoMudar)
      canalPresenca?.removeEventListener('message', deOutraAba)
    }
  },
}
