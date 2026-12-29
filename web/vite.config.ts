import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { deploymentLogPlugin } from './scripts/deployment-log.mjs'

export default defineConfig(({ mode }) => ({
  base: '/',
  plugins: [react(), deploymentLogPlugin()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/pip/tutor/intentModel.json')) return 'pip-intent-model'
          if (
            id.includes('/src/content/') ||
            id.includes('/src/pip/library/booksData') ||
            id.includes('/src/pip/library/libraryRuntime') ||
            id.includes('/src/pip/library/search') ||
            id.includes('/src/pip/library/passages') ||
            id.includes('/src/pip/library/synonyms') ||
            id.includes('/src/rooms/node_01/vision/popup/lessons') ||
            id.includes('/src/rooms/node_01/vision/popup/markdown')
          ) {
            return 'pip-books-library'
          }
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
            return 'vendor-react'
          }
          if (id.includes('node_modules/three/') || id.includes('node_modules/@react-three/')) {
            return 'vendor-three'
          }
          if (id.includes('node_modules/lucide-react/')) return 'vendor-icons'
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    proxy: { '/api/': 'http://127.0.0.1:' + (loadEnv(mode, '.', 'API_PORT').API_PORT || 4174) },
  },
}))
