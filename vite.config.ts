import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 8765,
    // em produção /api é função serverless do mesmo projeto Vercel;
    // em dev o api/server.js local responde na 8899 e o proxy mantém a mesma URL.
    proxy: { '/api': { target: 'http://127.0.0.1:8899', changeOrigin: true } },
  },
  worker: { format: 'es' },
  // sourcemap fica fora: publicá-lo entrega 4,9 MB do TypeScript original a
  // quem abrir o DevTools, incluindo a tela do host e o runner. O gabarito não
  // está lá, mas a fonte do jogo está, e o combinado é que o aluno não a veja.
  build: { target: 'es2022', sourcemap: false },
})
