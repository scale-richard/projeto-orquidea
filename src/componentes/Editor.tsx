import { useRef } from 'react'
import { realcar } from './realce'

/**
 * Textarea com numeração ao lado e realce de Python por baixo.
 *
 * O texto colorido vive num `<pre>` atrás; o textarea fica por cima com a
 * própria letra transparente, só o cursor e a seleção visíveis. É o que
 * permite colorir sem abrir mão da edição nativa — seleção, desfazer, teclado
 * do celular — que uma reimplementação perderia.
 *
 * Tab insere indentação em vez de pular o foco, que é o mínimo para escrever
 * Python sem raiva.
 */
export default function Editor({
  valor,
  aoMudar,
  travado = false,
  semColar = false,
  aoTentarColar,
}: {
  valor: string
  aoMudar: (v: string) => void
  travado?: boolean
  /** Recusa colar, copiar e recortar dentro do terminal. */
  semColar?: boolean
  aoTentarColar?: () => void
}) {
  const fundo = useRef<HTMLPreElement>(null)
  const linhas = valor.split('\n').length

  return (
    <div className="editor">
      <div className="gutter" aria-hidden="true">
        {Array.from({ length: linhas }, (_, i) => i + 1).join('\n')}
      </div>
      <div className="campo">
        <pre
          className="realce"
          ref={fundo}
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: realcar(valor) }}
        />
        <textarea
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-label="Editor de código Python"
          readOnly={travado}
          value={valor}
          // O realce não rola junto sozinho: ele é outro elemento. Sem isto, o
          // código colorido fica para trás assim que a função passa de uma tela.
          onScroll={(e) => {
            const f = fundo.current
            if (!f) return
            f.scrollTop = e.currentTarget.scrollTop
            f.scrollLeft = e.currentTarget.scrollLeft
          }}
          // Bloquear cópia e colagem é um limite de sala de aula, não uma
          // garantia: quem souber abrir o DevTools contorna em dez segundos.
          // Serve para que a resposta pronta não circule por acidente no chat
          // da turma, e para que o esforço de colar seja maior que o de pensar.
          onPaste={
            semColar
              ? (e) => {
                  e.preventDefault()
                  aoTentarColar?.()
                }
              : undefined
          }
          onCopy={semColar ? (e) => e.preventDefault() : undefined}
          onCut={semColar ? (e) => e.preventDefault() : undefined}
          onContextMenu={semColar ? (e) => e.preventDefault() : undefined}
          onDrop={
            semColar
              ? (e) => {
                  e.preventDefault()
                  aoTentarColar?.()
                }
              : undefined
          }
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
    </div>
  )
}
