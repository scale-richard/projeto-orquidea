import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { rotas } from './rotas'
import './estilos/global.css'

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <RouterProvider router={rotas} />
  </StrictMode>,
)
