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
  build: { target: 'es2022', sourcemap: true },
})
