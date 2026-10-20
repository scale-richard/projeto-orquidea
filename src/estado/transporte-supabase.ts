import { sb, sessaoAnonima } from '../supabase'
import type { Transporte, Veredito, Anuncio } from './transporte'
import { VAZIA, codigoNovo, type Partida, type Ocorrencia, type Marca } from './partida'

/**
 * Transporte de verdade: Postgres com RLS e Realtime. É o que faz a sala existir
 * entre máquinas diferentes, que o localStorage nunca conseguiu.
 *
 * O desenho tem uma regra: o cliente não é fonte de autoridade. Cada operação é
 * uma escrita que as políticas do banco autorizam ou recusam — o aluno só insere
 * o próprio envio, só o host muda a fase e grava parecer. Se este arquivo tiver
 * um bug, o pior que acontece é a tela errar; o banco não deixa passar.
 */

/** A sala que esta aba está acompanhando. Sobrevive ao F5 no meio da aula. */
const CHAVE_SALA = 'orquidea_sala_id'

const lerSalaId = () => {
  try {
    return localStorage.getItem(CHAVE_SALA)
  } catch {
    return null
  }
}
const guardarSalaId = (id: string) => {
  try {
    localStorage.setItem(CHAVE_SALA, id)
  } catch {
    /* aba anônima: a sala vale só enquanto ela estiver aberta */
  }
}

function esquecerSala() {
  salaId = null
  if (inscricao) {
    void sb.removeChannel(inscricao)
    inscricao = null
  }
  try {
    localStorage.removeItem(CHAVE_SALA)
  } catch {
    /* nada a limpar */
  }
}

let salaId: string | null = lerSalaId()

/** Linhas como o banco as guarda. Só o que este arquivo precisa enxergar. */
type LinhaSala = {
  id: string
  codigo: string
  fase: Partida['fase']
  indice: number
  termina_em: string | null
  vitrine: Ocorrencia[]
  marcas: Marca[]
  api: { base: string; token: string } | null
}
type LinhaAgente = { id: string; nick: string; avatar: string; pontos: number }
type LinhaEnvio = {
  agente_id: string
  desafio_key: string
  codigo: string
  segundos: number
  aprovado: boolean | null
  pontos: number | null
  parecer: string | null
}

/** O que `resumo_envios` devolve: quem selou, onde, e se passou. Sem código. */
type LinhaResumo = { agente_id: string; desafio_key: string; aprovado: boolean | null }

/**
 * Monta a partida a partir das três tabelas.
 *
 * O aluno só enxerga o próprio envio — é o RLS que corta, não este código — e
 * por isso a tela dele mostra o parecer dele e nada do vizinho, enquanto a do
 * host recebe a lista inteira para julgar.
 */
async function montar(id: string): Promise<Partida | null> {
  const [sala, agentes, envios, resumo] = await Promise.all([
    sb.from('salas').select('*').eq('id', id).maybeSingle(),
    sb.from('agentes').select('id, nick, avatar, pontos').eq('sala_id', id),
    sb
      .from('envios')
      .select('agente_id, desafio_key, codigo, segundos, aprovado, pontos, parecer')
      .eq('sala_id', id),
    /**
     * Quem selou, sem o que foi selado.
     *
     * O RLS só deixa o agente ler o próprio envio e o host ler todos — é o que
     * impede a cola. O telão não é nenhum dos dois, então ele lia zero e o
     * projetor mostrava "0 de 0" com a turma inteira selando: a barra que
     * deveria criar a tensão da ocorrência ficava morta a aula toda.
     *
     * A função devolve só o esqueleto (quem, qual ocorrência, passou ou não).
     * Código e parecer continuam fechados, que é o que precisa ficar fechado.
     */
    sb.rpc('resumo_envios', { p_sala: id }),
  ])
  const s = sala.data as LinhaSala | null
  if (!s) return null

  return {
    codigo: s.codigo,
    fase: s.fase,
    indice: s.indice,
    marcas: s.marcas ?? [],
    terminaEm: s.termina_em ? new Date(s.termina_em).getTime() : null,
    vitrine: s.vitrine ?? [],
    api: s.api,
    agentes: ((agentes.data ?? []) as LinhaAgente[]).map((a) => ({
      id: a.id,
      nick: a.nick,
      avatar: a.avatar,
      pontos: a.pontos,
    })),
    // O esqueleto primeiro, o envio de verdade por cima: quem enxerga o
    // próprio código (o agente) ou todos (o host) não perde nada, e quem não
    // enxerga nenhum (o telão) passa a saber que o envio existe.
    envios: (() => {
      const por = new Map<string, Partida['envios'][number]>()
      for (const r of (resumo.data ?? []) as LinhaResumo[]) {
        por.set(`${r.desafio_key}|${r.agente_id}`, {
          agenteId: r.agente_id,
          key: r.desafio_key,
          codigo: '',
          segundos: 0,
          aprovado: r.aprovado,
          pontos: 0,
          parecer: '',
        })
      }
      for (const e of (envios.data ?? []) as LinhaEnvio[]) {
        por.set(`${e.desafio_key}|${e.agente_id}`, {
          agenteId: e.agente_id,
          key: e.desafio_key,
          codigo: e.codigo,
          segundos: e.segundos,
          aprovado: e.aprovado,
          pontos: e.pontos ?? 0,
          parecer: e.parecer ?? '',
        })
      }
      return [...por.values()]
    })(),
  }
}

const ouvintes = new Set<(p: Partida) => void>()
let inscricao: ReturnType<typeof sb.channel> | null = null
let pendente: ReturnType<typeof setTimeout> | null = null

/**
 * Qualquer mudança nas três tabelas remonta a partida inteira.
 *
 * Aplicar o payload do evento seria mais econômico, mas obrigaria a reproduzir
 * aqui as regras do banco e a tratar evento fora de ordem; com trinta alunos o
 * custo de reler é irrelevante e o estado nunca diverge. A espera de 120 ms
 * junta a rajada de selagens do fim do tempo numa leitura só.
 */
/**
 * A espera de 120 ms só junta eventos próximos; dois eventos mais afastados
 * disparam duas leituras que correm ao mesmo tempo, e nada garante que
 * terminem na ordem em que começaram. Sem o selo abaixo, a leitura mais velha
 * chegando depois reescreve a tela com um estado anterior — foi assim que um
 * aluno ficou com a ocorrência aberta e o cronômetro em 00:00, porque recebeu
 * de volta a sala de antes da liberação.
 */
let selo = 0
let pendenteDesde = 0

/** Espera curta entre eventos próximos, e um teto para não adiar sem fim. */
const ESPERA = 120
const TETO = 600

function avisar() {
  if (!salaId) return
  const agora = Date.now()
  if (!pendenteDesde) pendenteDesde = agora
  if (pendente) clearTimeout(pendente)

  // Numa rajada — cinquenta agentes selando nos últimos segundos — os eventos
  // chegam encavalados. Adiar a cada novo evento junta a rajada inteira numa
  // leitura só; o teto garante que a tela não fique esperando a rajada acabar.
  const espera = agora - pendenteDesde >= TETO ? 0 : ESPERA

  pendente = setTimeout(async () => {
    pendenteDesde = 0
    const meu = ++selo
    const p = salaId ? await montar(salaId) : null
    if (p && meu === selo) ouvintes.forEach((ao) => ao(p))
  }, espera)
}

/**
 * A checagem das máquinas anda pelo mesmo canal da sala, como presença.
 *
 * Presença é o lugar certo: o que interessa é o estado de uma máquina agora, e
 * ele morre junto com a aba — nada disso deveria sobrar numa tabela depois da
 * aula, nem exigir política de escrita nova só para o aluno dizer "estou de
 * pé". E por não ser dado da partida, se isto falhar inteiro o jogo não sente.
 */
const ouvintesPresenca = new Set<(l: Anuncio[]) => void>()
let meuAnuncio: Anuncio | null = null

function difundirPresenca(canal: ReturnType<typeof sb.channel>) {
  if (!ouvintesPresenca.size) return
  // Uma máquina pode aparecer em mais de uma chave (reconexão, duas abas): o
  // id do agente é quem manda, e o último anúncio dele é o que vale.
  const porId = new Map<string, Anuncio>()
  for (const metas of Object.values(canal.presenceState() as Record<string, Anuncio[]>)) {
    for (const m of metas) if (m?.id) porId.set(m.id, m)
  }
  const lista = [...porId.values()]
  ouvintesPresenca.forEach((ao) => ao(lista))
}

function acompanhar(id: string) {
  if (inscricao) void sb.removeChannel(inscricao)
  const canal = sb.channel(`sala:${id}`)
  inscricao = canal
    .on('postgres_changes', { event: '*', schema: 'public', table: 'salas', filter: `id=eq.${id}` }, avisar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'agentes', filter: `sala_id=eq.${id}` }, avisar)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'envios', filter: `sala_id=eq.${id}` }, avisar)
    .on('presence', { event: 'sync' }, () => difundirPresenca(canal))
    .subscribe((estado) => {
      if (estado !== 'SUBSCRIBED') return
      difundirPresenca(canal)
      // O anúncio pode ter sido feito antes de o canal subir — o aluno se
      // identifica e a checagem começa na hora, sem esperar o Realtime.
      if (meuAnuncio) void canal.track(meuAnuncio).catch(() => {})
    })
}

export const transporteSupabase: Transporte = {
  nome: 'supabase',

  async abrirSala(vitrine, api) {
    // Quem conduz também entra anônimo. O uid desta sessão vira `host_id`, e é
    // só ele que autoriza avançar fase e lançar pontos nesta sala.
    await sessaoAnonima()
    const u = (await sb.auth.getUser()).data.user
    if (!u) throw new Error('não consegui abrir sessão para conduzir')

    // As salas anteriores desta credencial deixam de existir. Sem isto a sala
    // de ontem continua no ar e o aluno que guardou o endereço volta para ela:
    // a turma se divide em duas operações sem ninguém perceber. Agentes e
    // envios das salas antigas saem junto, por cascade.
    await sb.from('salas').delete().eq('host_id', u.id)

    // Código curto e legível de longe: o aluno vai digitá-lo olhando o telão.
    // `codigo` é unique, então em colisão o banco recusa e a gente tenta outro.
    for (let tentativa = 0; tentativa < 8; tentativa++) {
      const codigo = codigoNovo()
      const { data, error } = await sb
        .from('salas')
        .insert({
          codigo,
          host_id: u.id,
          vitrine,
          api,
          marcas: Array(vitrine.length).fill(null),
        })
        .select('*')
        .single()
      if (!error && data) {
        salaId = data.id
        guardarSalaId(data.id)
        acompanhar(data.id)
        return (await montar(data.id)) ?? { ...VAZIA, codigo }
      }
      if (error && error.code !== '23505') throw error // 23505 = unique_violation
    }
    throw new Error('não consegui sortear um código livre')
  },

  async entrarNaSala(codigo, nick, avatar) {
    await sessaoAnonima()
    const u = (await sb.auth.getUser()).data.user
    if (!u) return null

    const { data: sala } = await sb
      .from('salas')
      .select('id')
      .eq('codigo', codigo.trim().toUpperCase())
      .maybeSingle()
    if (!sala) return null

    // Reentrada depois de um F5 cai aqui de novo: upsert mantém os pontos que o
    // host já lançou, porque só nick e avatar são atualizados.
    const { error } = await sb
      .from('agentes')
      .upsert({ sala_id: sala.id, id: u.id, nick, avatar, pontos: 0 }, { onConflict: 'sala_id,id', ignoreDuplicates: true })
    if (error && error.code !== '23505') throw error

    salaId = sala.id
    guardarSalaId(sala.id)
    acompanhar(sala.id)
    return montar(sala.id)
  },

  /**
   * Retoma a sala que esta aba acompanhava — mas só se o endereço não pedir
   * outra. O aluno guarda a sala no navegador para sobreviver ao F5, e isso se
   * voltava contra ele: aberto o link de uma operação nova, a sala guardada
   * ganhava e ele caía na de ontem, sem nada na tela explicando.
   *
   * Devolve null quando a sala guardada não existe mais — foi encerrada — e aí
   * a tela volta à identificação em vez de ficar num estado morto.
   */
  async retomar() {
    const pedida = new URLSearchParams(location.search).get('sala')?.trim().toUpperCase()
    const id = lerSalaId()
    if (!id) return null

    const p = await montar(id)
    if (!p) {
      esquecerSala()
      return null
    }
    if (pedida && p.codigo !== pedida) {
      esquecerSala()
      return null
    }

    salaId = id
    acompanhar(id)
    return p
  },

  async mudarFase({ fase, indice, terminaEm, marcas, revelar }) {
    if (!salaId) return
    const campos: Record<string, unknown> = {
      fase,
      indice,
      marcas,
      termina_em: terminaEm ? new Date(terminaEm).toISOString() : null,
    }
    if (revelar) {
      // Troca só a posição que abre agora. Reler antes de escrever evita apagar
      // o que já foi revelado se a aba estiver com uma cópia velha da vitrine.
      const { data } = await sb.from('salas').select('vitrine').eq('id', salaId).single()
      const atual = ((data?.vitrine ?? []) as Ocorrencia[]).slice()
      atual[indice] = revelar
      campos.vitrine = atual
    }
    const { error } = await sb.from('salas').update(campos).eq('id', salaId)
    if (error) throw error
  },

  async selar(desafioKey, codigo, segundos) {
    if (!salaId) return { ok: false, motivo: 'Esta aba não está em nenhuma operação.' }
    const u = (await sb.auth.getUser()).data.user
    if (!u) return { ok: false, motivo: 'Sua sessão caiu. Recarregue a página e entre de novo.' }
    const { error } = await sb.from('envios').insert({
      sala_id: salaId,
      agente_id: u.id,
      desafio_key: desafioKey,
      codigo,
      segundos,
    })
    if (!error) return { ok: true }
    // 23505 é o envio único batendo na primary key: selar duas vezes não é erro
    // de rede, é a regra funcionando.
    if (error.code === '23505') return { ok: true }
    // 42501 é o RLS recusando: na prática, a ocorrência já foi encerrada.
    if (error.code === '42501') {
      return { ok: false, motivo: 'A Ordem já encerrou esta ocorrência — o envio não entra mais.' }
    }
    return { ok: false, motivo: `Não consegui selar: ${error.message}` }
  },

  async julgar(desafioKey, vereditos: Veredito[]) {
    if (!salaId || !vereditos.length) return
    const id = salaId

    // Um update por envio: a política de host autoriza cada um, e um upsert em
    // lote precisaria reenviar o código do aluno, que o host não deve reescrever.
    await Promise.all(
      vereditos.map((v) =>
        sb
          .from('envios')
          .update({ aprovado: v.aprovado, pontos: v.pontos, parecer: v.parecer })
          .eq('sala_id', id)
          .eq('agente_id', v.agenteId)
          .eq('desafio_key', desafioKey),
      ),
    )

    // Pontuação é acumulada: lê o que o agente tem e soma o desta ocorrência.
    const { data } = await sb.from('agentes').select('id, pontos').eq('sala_id', id)
    const atual = new Map((data ?? []).map((a) => [a.id as string, a.pontos as number]))
    await Promise.all(
      vereditos
        .filter((v) => v.pontos > 0)
        .map((v) =>
          sb
            .from('agentes')
            .update({ pontos: (atual.get(v.agenteId) ?? 0) + v.pontos })
            .eq('sala_id', id)
            .eq('id', v.agenteId),
        ),
    )
  },

  async novaSala() {
    esquecerSala()
  },

  async espelhar(codigo) {
    // Precisa de sessão: ler a sala é uma consulta que o RLS só libera a quem
    // está autenticado. O telão entra anônimo como qualquer um, mas não cria
    // agente nenhum — ele observa.
    await sessaoAnonima()
    const { data } = await sb
      .from('salas')
      .select('id')
      .eq('codigo', codigo.trim().toUpperCase())
      .maybeSingle()
    if (!data) return null
    salaId = data.id
    guardarSalaId(data.id)
    acompanhar(data.id)
    return montar(data.id)
  },

  async identidade() {
    return (await sb.auth.getUser()).data.user?.id ?? ''
  },

  ouvir(aoMudar) {
    ouvintes.add(aoMudar)
    if (salaId && !inscricao) acompanhar(salaId)
    return () => {
      ouvintes.delete(aoMudar)
    }
  },

  async anunciar(a) {
    meuAnuncio = a
    if (!inscricao) return
    try {
      await inscricao.track(a)
    } catch {
      /* canal ainda subindo: o subscribe reenvia */
    }
  },

  ouvirPresenca(aoMudar) {
    ouvintesPresenca.add(aoMudar)
    if (salaId && !inscricao) acompanhar(salaId)
    if (inscricao) difundirPresenca(inscricao)
    return () => {
      ouvintesPresenca.delete(aoMudar)
    }
  },
}
