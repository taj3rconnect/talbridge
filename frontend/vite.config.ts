import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  server: {
    port: 3016,
    host: '0.0.0.0',
    allowedHosts: ['talbridge.aptask.com'],
    proxy: {
      '/health': 'http://backend:8016',
      '/ats': 'http://backend:8016',
      '/api-keys': 'http://backend:8016',
      '/usage': 'http://backend:8016',
    },
  },
})
