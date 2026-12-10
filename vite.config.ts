import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/image/',
  resolve: { tsconfigPaths: true },
  worker: { format: 'es' },
  plugins: [react(), tailwindcss()],
  preview: {
    allowedHosts: ['.ngrok-free.app'],
  },
})
