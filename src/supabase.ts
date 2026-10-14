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
export async function sessaoAnonima(nick?: string): Promise<Session> {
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

  const sessao = atual ?? (await sb.auth.signInAnonymously()).data.session
  if (!sessao) throw new Error('não consegui abrir sessão anônima')
  if (nick) await sb.auth.updateUser({ data: { nick } })
  return sessao
}
