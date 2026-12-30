import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react()
  ],
  server: {
    // The browser calls /api/... on the Vite dev server (same origin, no CORS), and Vite
    // forwards it to FastAPI inside WSL. This avoids Windows' localhost:8000, which can be
    // taken by another program or a `netsh portproxy` rule.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
