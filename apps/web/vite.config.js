import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'

// `vite preview` serves the production headers from vercel.json, so a CSP
// problem shows up in the end-to-end tests instead of after publishing. The
// local backend's addresses stand in for the hosted ones.
function productionHeaders(env) {
  const rule = JSON.parse(fs.readFileSync(new URL('./vercel.json', import.meta.url))).headers.find((h) => h.source === '/(.*)')
  return {
    name: 'production-headers',
    configurePreviewServer(server) {
      server.middlewares.use((_req, res, next) => {
        for (const { key, value } of rule.headers) {
          if (key === 'Strict-Transport-Security') continue
          res.setHeader(key, value
            .replace('https://*.supabase.co', new URL(env.VITE_SUPABASE_URL).origin)
            .replace('https://*.r2.cloudflarestorage.com', env.VITE_ASSETS_ORIGIN || ''))
        }
        next()
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, import.meta.dirname, 'VITE_'), ...process.env }
  for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_KEY']) {
    if (!env[name]) throw new Error(`${name} não definida. Rode "npm run setup" na raiz do projeto.`)
  }
  return {
    plugins: [react(), productionHeaders(env)],
    resolve: { dedupe: ['react', 'react-dom'] },
    server: { port: 5174, strictPort: true },
    build: { target: 'es2022' },
  }
})
