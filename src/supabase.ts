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
 * Aluno entra sem e-mail: sessão anônima de verdade, com JWT.
 * É isso que deixa o RLS checar `auth.uid()` em vez de confiar num token no corpo da RPC.
 */
export async function entrarComoAgente(nick: string): Promise<Session> {
  const atual = (await sb.auth.getSession()).data.session
  const sessao = atual ?? (await sb.auth.signInAnonymously()).data.session
  if (!sessao) throw new Error('não consegui abrir sessão anônima')
  await sb.auth.updateUser({ data: { nick } })
  return sessao
}

/** Host usa e-mail de verdade: a tabela `hosts` é quem autoriza liberar ocorrência. */
export async function entrarComoHost(email: string) {
  return sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${location.origin}/host` },
  })
}

export async function souHost(): Promise<boolean> {
  const { data } = await sb.from('hosts').select('id').limit(1)
  return (data?.length ?? 0) > 0
}
