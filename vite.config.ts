import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { lingui } from '@lingui/vite-plugin'

// Production hosting needs these headers too for multithreaded inference.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  plugins: [
    react(),
    lingui({ macroTransform: true }),
  ],
  build: {
    chunkSizeWarningLimit: 600,
    // ONNX's proxy worker imports its own bundle. Keep shared bundler helpers
    // out of the app entry, so loading them cannot start React in the worker.
    rolldownOptions: {
      preserveEntrySignatures: 'strict',
    },
  },
})
