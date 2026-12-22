import { checkAuth } from './checkAuth'
import { readConfig } from './src/lib/config'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(async ({ mode, command }) => {
  const env = loadEnv(mode, process.cwd())
  const unsafe = Object.keys(env).filter(name =>
    /(?:SECRET|SERVICE_ROLE|PASSWORD|DATABASE_URL|REDIS_URL|API_KEY|PRIVATE_KEY|ACCESS_TOKEN)/i.test(name)
    || /^(?:sk-|gsk_|AIza|sb_secret_|github_pat_)/.test(env[name].trim())
  )
  if (unsafe.length) throw new Error('Remove private credentials from public Vite variables: ' + unsafe.join(', '))
  if (command === 'build' && process.env.VERCEL === '1') {
    const config = readConfig(env, true)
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
