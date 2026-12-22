import { checkAuth } from './checkAuth'
import { readConfig } from './src/lib/config'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(async ({ mode, command }) => {
  if (command === 'build' && process.env.VERCEL === '1') {
    const config = readConfig(loadEnv(mode, process.cwd()), true)
    if (config.errors.length) {
      throw new Error('Check Vercel environment variables before deploying: ' + config.errors.join(', '))
    }
    await checkAuth(config.supabaseUrl, config.key)
  }
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
        '/health': {
          target: 'http://localhost:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
