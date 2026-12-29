import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: { watch: { usePolling: process.platform === 'win32', interval: 1000, ignored: ['**/*.md', '**/tests/artifacts/**'] } },
  plugins: [react(), tailwindcss()],
  build: { rollupOptions: { output: { manualChunks: { supabase: ['@supabase/supabase-js'] } } } },
})
