/**
 * Realce de Python para o terminal do agente.
 *
 * Um tokenizador curto em vez de uma biblioteca: o editor é um textarea com um
 * `<pre>` colorido atrás, e os dois precisam concordar caractere a caractere.
 * Qualquer realce que reescreva espaços, quebre linhas ou insira elementos de
 * largura própria desalinha o cursor do texto — e um cursor fora do lugar, com
 * o cronômetro correndo, é pior do que não ter cor nenhuma.
 */

const PALAVRAS = new Set([
  'False','None','True','and','as','assert','async','await','break','class','continue','def','del',
  'elif','else','except','finally','for','from','global','if','import','in','is','lambda','nonlocal',
  'not','or','pass','raise','return','try','while','with','yield',
])

const EMBUTIDOS = new Set([
  'abs','all','any','bool','dict','dir','enumerate','filter','float','format','get','getattr','int',
  'isinstance','items','join','keys','len','list','map','max','min','next','open','print','range',
  'repr','res','reversed','round','set','sorted','str','sum','tuple','type','values','zip',
])

export type Pedaco = { txt: string; cls: string }

const ESCAPA = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Divide em pedaços preservando TODO caractere, inclusive espaços e quebras. */
export function fatiar(codigo: string): Pedaco[] {
  const saida: Pedaco[] = []
  let i = 0
  const empurrar = (txt: string, cls: string) => {
    if (!txt) return
    const ultimo = saida[saida.length - 1]
    if (ultimo && ultimo.cls === cls) ultimo.txt += txt
    else saida.push({ txt, cls })
  }

  while (i < codigo.length) {
    const c = codigo[i]!

    if (c === '#') {
      const fim = codigo.indexOf('\n', i)
      const ate = fim === -1 ? codigo.length : fim
      empurrar(codigo.slice(i, ate), 'c-nota')
      i = ate
      continue
    }

    if (c === '"' || c === "'") {
      const tripla = codigo.startsWith(c.repeat(3), i)
      const marca = tripla ? c.repeat(3) : c
      let j = i + marca.length
      while (j < codigo.length) {
        if (codigo[j] === '\\') { j += 2; continue }
        if (codigo.startsWith(marca, j)) { j += marca.length; break }
        // Uma aspa simples não atravessa a linha: sem isto, uma aspa não
        // fechada pintaria o resto do arquivo inteiro de string.
        if (!tripla && codigo[j] === '\n') break
        j++
      }
      empurrar(codigo.slice(i, j), 'c-texto')
      i = j
      continue
    }

    if (/[0-9]/.test(c) && !/[A-Za-z_]/.test(codigo[i - 1] ?? '')) {
      let j = i
      while (j < codigo.length && /[0-9._xXa-fA-F]/.test(codigo[j]!)) j++
      empurrar(codigo.slice(i, j), 'c-numero')
      i = j
      continue
    }

    if (/[A-Za-z_]/.test(c)) {
      let j = i
      while (j < codigo.length && /[A-Za-z0-9_]/.test(codigo[j]!)) j++
      const palavra = codigo.slice(i, j)
      const anterior = codigo.slice(0, i).match(/(\w+)\s+$/)?.[1]
      const chamada = codigo[j] === '('
      const cls = PALAVRAS.has(palavra)
        ? 'c-chave'
        : anterior === 'def' || anterior === 'class'
          ? 'c-nome'
          : chamada || EMBUTIDOS.has(palavra)
            ? 'c-func'
            : ''
      empurrar(palavra, cls)
      i = j
      continue
    }

    if ('+-*/%<>=!&|^~'.includes(c)) { empurrar(c, 'c-op'); i++; continue }
    if ('()[]{},:.'.includes(c)) { empurrar(c, 'c-pont'); i++; continue }

    empurrar(c, '')
    i++
  }
  return saida
}

/**
 * HTML do realce. Termina com uma quebra a mais de propósito: sem ela, o
 * navegador descarta a última linha vazia e o fundo some embaixo do cursor
 * quando o agente aperta Enter no fim do arquivo.
 */
export function realcar(codigo: string): string {
  return (
    fatiar(codigo)
      .map((p) => (p.cls ? `<span class="${p.cls}">${ESCAPA(p.txt)}</span>` : ESCAPA(p.txt)))
      .join('') + '\n'
  )
}
