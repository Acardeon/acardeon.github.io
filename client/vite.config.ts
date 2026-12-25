import { fileURLToPath } from 'node:url'
import { serverOrigin } from './serverUrl.js'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const project = fileURLToPath(new URL('..', import.meta.url))

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, project, '')
  const pages = mode === 'pages'
  const backend = serverOrigin(process.env.VITE_SERVER_URL ?? fileEnv.VITE_SERVER_URL, pages)
  const port = process.env.PORT || fileEnv.PORT || '3000'

  return {
    root: fileURLToPath(new URL('.', import.meta.url)),
    envDir: project,
    base: './',
    plugins: [react(), {
      name: 'public-client',
      transformIndexHtml: {
        order: 'pre',
        handler: html => pages || backend ? html.replace('/src/local.tsx', '/src/main.tsx') : html,
      },
    }],
    build: {
      outDir: fileURLToPath(new URL(pages ? '../dist/pages' : '../dist/client', import.meta.url)),
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom'],
            motion: ['framer-motion'],
            webgl: ['three'],
            network: ['socket.io-client', 'zod'],
          },
        },
      },
    },
    server: {
      host: process.env.VITE_HOST || '127.0.0.1',
      proxy: backend ? undefined : {
        '/api': { target: 'http://127.0.0.1:' + port },
        '/socket.io': { target: 'http://127.0.0.1:' + port, ws: true },
      },
    },
  }
})
