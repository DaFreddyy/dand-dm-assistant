/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BACKEND = 'http://127.0.0.1:8765'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { chunkSizeWarningLimit: 8000 }, // lokale App – Bundle-Größe unkritisch (inkl. Regeldaten)
  // Große Regeldaten als JSON.parse("…") einbetten – deutlich schneller als JS-Objektliterale
  json: { stringify: true },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    host: '127.0.0.1',
    proxy: { '/api': BACKEND },
    // Abenteuer-Format und Beispiel liegen in ../docs (Download im Import-Dialog)
    fs: { allow: ['..'] },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
})
