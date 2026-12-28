import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Relative asset paths — the production build is loaded via `file://` in
  // the packaged Electron app, where absolute paths (`/assets/...`) resolve
  // to the filesystem root instead of dist/ and fail to load.
  base: './',
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  build: { outDir: 'dist/renderer', emptyOutDir: true },
  server: {
    port: 5173,
    strictPort: true,
  },
})
