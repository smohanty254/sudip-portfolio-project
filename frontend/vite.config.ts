import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { federation } from '@module-federation/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    federation({
      name: 'portfolio_shell',
      remotes: {
        form_designer: {
          type: 'module',
          name: 'form_designer',
          entry: process.env.FORM_DESIGNER_REMOTE_URL ?? 'http://localhost:4174/remoteEntry.js',
        },
      },
    }),
  ],
  server: {
    proxy: {
      '/api': 'http://localhost:4000',
      '/graphql': 'http://localhost:4000',
      '/socket.io': { target: 'ws://localhost:4000', ws: true },
      '/legacy-api': {
        target: 'http://localhost:4001',
        rewrite: (path) => path.replace(/^\/legacy-api/, ''),
      },
    },
  },
})
