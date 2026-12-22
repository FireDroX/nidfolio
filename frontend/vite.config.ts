import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', ['APP_NAME', 'PORT'])
  process.env.VITE_APP_NAME = env.APP_NAME ?? process.env.APP_NAME ?? ''

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: `http://localhost:${env.PORT ?? '3000'}`, changeOrigin: false },
      },
    },
  }
})
