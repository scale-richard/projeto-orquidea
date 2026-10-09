import s from '../fases/Jogador.module.css'

/**
 * Textarea com numeração ao lado. Tab insere indentação em vez de pular o foco,
 * que é o mínimo para escrever Python sem raiva.
 */
export default function Editor({
  valor,
  aoMudar,
  travado = false,
}: {
  valor: string
  aoMudar: (v: string) => void
  travado?: boolean
}) {
  const linhas = valor.split('\n').length
  return (
    <div className={s.editor}>
      <div className={s.gutter} aria-hidden="true">
        {Array.from({ length: linhas }, (_, i) => i + 1).join('\n')}
      </div>
      <textarea
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        aria-label="Editor de código Python"
        readOnly={travado}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return
          e.preventDefault()
          const el = e.currentTarget
          const { selectionStart: a, selectionEnd: b } = el
          const novo = valor.slice(0, a) + '    ' + valor.slice(b)
          aoMudar(novo)
          requestAnimationFrame(() => el.setSelectionRange(a + 4, a + 4))
        }}
      />
    </div>
  )
}
