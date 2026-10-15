import type { Partida, Ocorrencia, Fase, Marca } from './partida'

export type Veredito = { agenteId: string; aprovado: boolean; pontos: number; parecer: string }

/**
 * O que a máquina de cada agente diz sobre si mesma, no saguão.
 *
 * Não dá para ensaiar com cinquenta computadores antes do dia: eles só existem
 * na aula. Então a checagem vive dentro da versão final e acontece sozinha
 * enquanto a turma digita o nick — Python de pé, API respondendo. Quem conduz
 * lê "47 de 50 prontos" antes de liberar a primeira ocorrência, que é o último
 * momento em que ainda dá para agir.
 *
 * Isto não passa pelo banco: é presença de Realtime, que morre com a aba. Não
 * é dado da partida, é o estado de uma máquina agora.
 */
export type Anuncio = {
  id: string
  nick: string
  estado: 'checando' | 'pronto' | 'falhou'
  /** O que falhou, em uma linha, para o host saber o que fazer. */
  detalhe?: string
}

/**
 * O jogo não sabe por onde a partida trafega. Duas implementações:
 *
 * - local: localStorage + BroadcastChannel. Abas do mesmo navegador, sem
 *   servidor. É o que permite ensaiar a aula inteira offline.
 * - supabase: Postgres + Realtime. Máquinas diferentes, que é o caso da turma.
 *
 * As operações são por intenção, não "publique este objeto". É o que permite o
 * RLS autorizar cada uma: o aluno só insere o próprio envio, só o host muda a
 * fase e grava parecer. Um publicador genérico exigiria confiar no cliente.
 */
export type Transporte = {
  nome: 'local' | 'supabase'

  /** Host: cria (ou recupera) a sala com o dossiê carregado. */
  abrirSala: (vitrine: Ocorrencia[], api: { base: string; token: string }) => Promise<Partida>

  /** Aluno: entra pelo código que está no telão. Null quando a sala não existe. */
  entrarNaSala: (codigo: string, nick: string, avatar: string) => Promise<Partida | null>

  /**
   * Reabre a sala que esta aba já estava acompanhando.
   *
   * `codigoPedido` é o código que o endereço nomeia. Quando ele não bate com a
   * sala guardada, a guardada é descartada: o link é mais novo que o navegador.
   */
  retomar: (codigoPedido?: string) => Promise<Partida | null>

  /**
   * Telão: acompanha uma sala pelo código, sem entrar nela como agente.
   *
   * É o que permite projetar de outra máquina. Sem isso o telão só existia no
   * navegador de quem conduz, porque dependia da sala guardada ali.
   */
  espelhar: (codigo: string) => Promise<Partida | null>

  /**
   * Host: avança a máquina de fases.
   *
   * `revelar` é a ocorrência que passa a valer agora. A sala nasce com as seis
   * em forma de talão — key, elemento, nível e tempo, o bastante para o selo e
   * para a contagem — e o enunciado de cada uma só é publicado no momento em
   * que ela abre. Sem isso, um aluno com o DevTools lê os seis enunciados no
   * primeiro minuto e trabalha adiantado.
   */
  mudarFase: (f: {
    fase: Fase
    indice: number
    terminaEm: number | null
    marcas: Marca[]
    revelar?: Ocorrencia
  }) => Promise<void>

  /**
   * Aluno: envio único da ocorrência aberta.
   *
   * Devolve o motivo quando não dá. Uma recusa do banco — ocorrência já
   * encerrada, envio repetido — não pode virar exceção engolida: o agente
   * clica, nada acontece, e ele não tem como saber se mandou ou não.
   */
  selar: (desafioKey: string, codigo: string, segundos: number) => Promise<{ ok: boolean; motivo?: string }>

  /** Host: grava o parecer de cada envio e soma os pontos. */
  julgar: (desafioKey: string, vereditos: Veredito[]) => Promise<void>

  /** Host: abandona a sala atual e começa outra. */
  novaSala: () => Promise<void>

  /**
   * Quem é este agente, no vocabulário do próprio transporte.
   *
   * Não dá para a loja inventar esse id: no local ele é um uuid de sessão, e
   * online é o usuário do Supabase, que é o que está gravado em `agentes.id`.
   * Enquanto a loja gerava o dele, o aluno entrava no banco e não se encontrava
   * na própria lista — a tela ficava presa na identificação sem erro nenhum.
   */
  identidade: () => Promise<string>

  /** Avisa quando qualquer parte da partida mudou. */
  ouvir: (aoMudar: (p: Partida) => void) => () => void

  /** Aluno: conta como está a máquina dele. Falhar aqui não atrapalha o jogo. */
  anunciar: (a: Anuncio) => Promise<void>

  /** Host: acompanha o que as máquinas da turma estão dizendo. */
  ouvirPresenca: (aoMudar: (lista: Anuncio[]) => void) => () => void
}
