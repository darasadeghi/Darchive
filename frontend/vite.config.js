import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Proxy API calls to the FastAPI backend so the frontend can use same-origin
// relative paths (/records, /discogs/search, ...) with no CORS fuss in dev.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/records': 'http://127.0.0.1:8000',
      '/discogs': 'http://127.0.0.1:8000',
      '/health': 'http://127.0.0.1:8000',
    },
  },
})
