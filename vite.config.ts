import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { redact } from '@tanstack/redact/vite'
import react from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'
import { pwa } from './scripts/pwa.ts'

export default defineConfig({
  ssr: { noExternal: true },
  plugins: [tanstackStart(), nitro(), react(), redact(), pwa()],
})
