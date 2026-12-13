import { federation } from '@module-federation/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    federation({
      name: 'form_designer',
      filename: 'remoteEntry.js',
      exposes: { './mount': './src/mount.tsx' },
    }),
  ],
  build: { target: 'esnext' },
})
