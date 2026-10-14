/**
 * Traz o Pyodide para dentro do projeto, na hora do build.
 *
 * Antes o navegador de cada agente buscava o Python no cdn.jsdelivr.net, ao
 * vivo. Numa turma de cinquenta isso é meio giga saindo pela rede do evento no
 * mesmo minuto — e, pior, uma rede corporativa que bloqueie o jsdelivr derruba
 * a aula inteira sem que nada do nosso lado esteja errado.
 *
 * Servindo do mesmo domínio, a dependência externa passa a existir só aqui, no
 * build: se o download falhar, falha a publicação, não a aula.
 *
 * Os arquivos não vão para o repositório: são 12 MB que o `npm run build`
 * recupera sozinho, e que todo clone carregaria à toa.
 */
import { mkdir, writeFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

const VERSAO = '0.28.3'
const BASE = `https://cdn.jsdelivr.net/pyodide/v${VERSAO}/full`
const DESTINO = new URL('../public/pyodide/', import.meta.url).pathname

// O núcleo, e só ele: o runtime, o interpretador compilado e a biblioteca
// padrão. Os pacotes científicos do Pyodide não entram — nenhum desafio os usa,
// e cada um deles custaria dezenas de megabytes.
const ARQUIVOS = [
  'pyodide.mjs',
  'pyodide.asm.js',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
]

async function existeComTamanho(caminho) {
  try {
    return (await stat(caminho)).size > 0
  } catch {
    return false
  }
}

await mkdir(DESTINO, { recursive: true })

let baixados = 0
for (const nome of ARQUIVOS) {
  const caminho = join(DESTINO, nome)
  if (await existeComTamanho(caminho)) continue
  const r = await fetch(`${BASE}/${nome}`)
  if (!r.ok) throw new Error(`não consegui baixar ${nome}: HTTP ${r.status}`)
  await writeFile(caminho, Buffer.from(await r.arrayBuffer()))
  baixados++
}

console.log(
  baixados ? `pyodide ${VERSAO}: ${baixados} arquivo(s) baixado(s)` : `pyodide ${VERSAO}: já estava aqui`,
)
