import { createClient, type Session } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

/** `?demo` roda sem servidor: backend falso no navegador, uma aba por agente. */
export const DEMO = new URLSearchParams(location.search).has('demo')

/**
 * Se o build saiu com as variáveis de ambiente. Falso é o caso perigoso: a tela
 * abre igual, mas cada máquina fica com a própria sala no localStorage e os
 * alunos nunca aparecem no telão. Por isso quem conduz precisa ver isso escrito.
 */
export const temSupabase = Boolean(url && key)

export const sb = createClient(url ?? 'http://demo.invalido', key ?? 'demo', {
  auth: { persistSession: true, autoRefreshToken: true },
  realtime: { params: { eventsPerSecond: 20 } },
})

/**
 * Sessão anônima: ninguém digita e-mail, nem o aluno nem quem conduz.
 *
 * Ela não existe para "logar" — existe para dar a cada aba um `auth.uid()`
 * próprio, que é o que o RLS usa para separar um agente do outro. Sem isso o
 * banco teria de acreditar num id mandado pelo cliente, e a aba do lado
 * viraria cola.
 *
 * Para quem conduz, o mesmo uid é o que marca a posse da sala: só quem a criou
 * avança fase e lança pontos. A consequência a saber é que a condução vive
 * nesta sessão — limpar os dados do navegador no meio da aula custa a sala.
 */
/**
 * Quem quer narrar a espera por credencial para o agente.
 *
 * Não passa pelo transporte de propósito: isto acontece antes de existir sala,
 * agente ou qualquer coisa que o jogo conheça.
 */
const espectadores = new Set<(msg: string) => void>()
export function aoEsperarCredencial(f: (msg: string) => void) {
  espectadores.add(f)
  return () => {
    espectadores.delete(f)
  }
}
const narrar = (msg: string) => espectadores.forEach((f) => f(msg))

/**
 * Pede uma credencial anônima, com paciência.
 *
 * O Supabase limita `signInAnonymously` a 30 por hora **por IP**, e os
 * cinquenta agentes da aula saem todos pelo mesmo IP da Caldeira. Quem chega
 * depois do trigésimo leva 429 — e, sem isto, o clique em "assumir posto"
 * simplesmente não funcionava, sem nada na tela.
 *
 * As esperas crescem e levam sorteio: cinquenta navegadores tentando de novo
 * no mesmo segundo refazem a rajada que causou o problema. O sorteio espalha.
 *
 * Importante: isto só compra tempo enquanto o balde reenche. O limite em si
 * tem de ser levantado no painel (Authentication → Rate Limits), senão o
 * último da fila espera dois minutos por vaga, não dois segundos.
 */
const ESPERAS = [4, 8, 15, 25, 40]

async function pedirCredencial(): Promise<Session> {
  for (let i = 0; ; i++) {
    const { data, error } = await sb.auth.signInAnonymously()
    if (data.session) {
      if (i) narrar('')
      return data.session
    }
    const base = ESPERAS[i]
    if (base === undefined) {
      throw new Error(
        error?.status === 429
          ? 'A Ordem está sem credenciais livres neste momento. Avise quem está conduzindo e tente novamente em um minuto.'
          : (error?.message ?? 'não consegui abrir sessão anônima'),
      )
    }
    const segundos = Math.round(base * (1 + Math.random() * 0.4))
    narrar(
      error?.status === 429
        ? `Fila de credenciais da Ordem. Sua vez em ${segundos}s…`
        : `A Ordem não respondeu. Tentando de novo em ${segundos}s…`,
    )
    await new Promise((r) => setTimeout(r, segundos * 1000))
  }
}

export async function sessaoAnonima(): Promise<Session> {
  let atual = (await sb.auth.getSession()).data.session

  // A sessão guardada pode apontar para um usuário que não existe mais — o
  // banco foi limpo, o projeto recriado, o usuário apagado no painel. O token
  // continua assinado e dentro da validade, então `getSession` a devolve como
  // boa, e só a primeira escrita falha: a chave estrangeira não acha o dono.
  // `getUser` pergunta ao servidor, que é a única forma de saber.
  if (atual) {
    const { error } = await sb.auth.getUser()
    if (error) {
      await sb.auth.signOut()
      atual = null
    }
  }

  // A sessão guardada é reaproveitada, e isso não é só economia: cada sessão
  // nova gasta uma vaga do limite por IP. Com ela, recarregar a página no meio
  // da aula não custa nada — sem ela, custaria a vaga de um colega.
  return atual ?? (await pedirCredencial())
}
