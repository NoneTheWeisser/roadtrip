import { createRequire } from 'node:module'
import { dirname } from 'node:path'

import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const require = createRequire(import.meta.url)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // maplibre-gl depends on zustand, which npm hoists to the repo root.
    // React stays in client/node_modules, so pin package dirs for subpath imports.
    alias: {
      react: dirname(require.resolve('react/package.json')),
      'react-dom': dirname(require.resolve('react-dom/package.json')),
    },
  },
  server: {
    proxy: {
      '/trip': { target: 'http://localhost:3001', changeOrigin: true },
      '/health': { target: 'http://localhost:3001', changeOrigin: true },
      '/reverse-geocode': { target: 'http://localhost:3001', changeOrigin: true },
    },
  },
})
