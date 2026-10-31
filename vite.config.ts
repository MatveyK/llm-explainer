import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { lingui } from '@lingui/vite-plugin'

export default defineConfig({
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
