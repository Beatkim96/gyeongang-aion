import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'node:path'
import { offlineManifest } from './offlineManifest.ts'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineManifest()],
  resolve: { alias: { '@shared': path.resolve(import.meta.dirname, '../functions/src/shared') } },
})
