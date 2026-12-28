import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [react(), cloudflare()],
  server: { host: '0.0.0.0', port: 5471, strictPort: true },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
