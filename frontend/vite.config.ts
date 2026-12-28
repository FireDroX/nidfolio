import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', ['APP_NAME', 'SITE_ORIGIN', 'PORT'])
  process.env.VITE_APP_NAME = env.APP_NAME ?? process.env.APP_NAME ?? ''
  process.env.VITE_SITE_ORIGIN = env.SITE_ORIGIN ?? process.env.SITE_ORIGIN ?? ''

  return {
    plugins: [react(), tailwindcss()],
    build: {
      assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    },
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': { target: `http://localhost:${env.PORT ?? '3000'}`, changeOrigin: false },
      },
    },
  }
})
