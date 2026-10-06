import { z } from 'zod'

/**
 * O gabarito mora só no navegador do host: em produção o arquivo não é servido,
 * o host carrega pela tela "Carregar dossiê". Validar no load evita descobrir
 * um JSON torto no meio da aula.
 */
const Desafio = z.object({
  key: z.string(),
  level: z.enum(['facil', 'medio', 'dificil']),
  time_min: z.number().positive(),
  fn: z.string(),
  elemento: z.enum(['sangue', 'morte', 'conhecimento', 'energia', 'medo', 'orquidea']),
  title: z.string(),
  story: z.string(),
  broken_code: z.string(),
  gabarito: z.string(),
  casos: z.array(z.unknown()),
  modo: z.literal('api'),
  reserva: z.boolean().optional(),
  limites: z
    .object({
      max_chamadas: z.number().optional(),
      min_chamadas: z.number().optional(),
      limite_max: z.number().optional(),
    })
    .optional(),
  intervalo_s: z.number().optional(),
  examples: z.array(z.object({ call: z.string(), expected: z.string() })),
  exemplos_src: z.array(z.object({ call: z.string() })).optional(),
})

export const Banco = z.object({
  trilha: z.string(),
  versao: z.number(),
  api: z.object({ base: z.string(), token: z.string() }),
  desafios: z.array(Desafio),
})

export type Desafio = z.infer<typeof Desafio>
export type Banco = z.infer<typeof Banco>

export function lerBanco(bruto: unknown): Banco {
  const r = Banco.safeParse(bruto)
  if (!r.success) {
    throw new Error(
      'dossiê inválido: ' + r.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; '),
    )
  }
  return r.data
}

/** A trilha principal do dia 28; o resto fica de reserva pro host liberar fora de ordem. */
export const trilha = (b: Banco) => b.desafios.filter((d) => !d.reserva)
export const reservas = (b: Banco) => b.desafios.filter((d) => d.reserva)
