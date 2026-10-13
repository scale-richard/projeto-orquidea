import { createBrowserRouter } from 'react-router'
import { lazy, Suspense, type ReactNode } from 'react'

const Jogador = lazy(() => import('./fases/Jogador'))
const Host = lazy(() => import('./fases/Host'))
const Telao = lazy(() => import('./fases/Telao'))
const Diagnostico = lazy(() => import('./fases/Diagnostico'))

/* Cada tela carrega sua própria cena 3D; sem split, o aluno baixaria o telão à toa. */
const espera = (n: ReactNode) => <Suspense fallback={<Carregando />}>{n}</Suspense>

function Carregando() {
  return (
    <div
      style={{
        display: 'grid',
        placeItems: 'center',
        height: '100%',
        fontFamily: 'var(--label)',
        letterSpacing: '.18em',
      }}
    >
      ABRINDO O ARQUIVO…
    </div>
  )
}

/**
 * Sem isto, um endereço errado digitado pelo aluno cai na tela crua do React
 * Router — "Hey developer 👋" e um stack trace. No meio da aula, o aluno precisa
 * de um caminho de volta, não de um aviso para quem programou.
 */
function Perdido() {
  return (
    <div className="join">
      <div className="join-card paper">
        <h1>Endereço fora do arquivo</h1>
        <p className="muted">
          Esta página não existe. Para entrar na operação, abra o endereço que está no telão.
        </p>
        <a className="btn" href="/">
          Ir para a entrada
        </a>
      </div>
    </div>
  )
}

export const rotas = createBrowserRouter([
  { path: '/', element: espera(<Jogador />) },
  { path: '/host', element: espera(<Host />) },
  { path: '/telao/:codigo', element: espera(<Telao />) },
  { path: '/diag', element: espera(<Diagnostico />) },
  { path: '*', element: <Perdido /> },
])
