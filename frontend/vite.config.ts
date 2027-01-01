import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { hashedStaticAssetsPlugin, hashHandVision, hashModels } from './scripts/asset-hashes.mjs'
import { softlabFigures } from './scripts/softlab-figures.mjs'

/** three.js, its React bindings and what only they use: apart from each other these would import in a circle. */
const THREE_AND_ITS_NEEDS =
  /node_modules\/(three|three-stdlib|@react-three|zustand|use-sync-external-store|suspend-react|its-fine|react-use-measure|@babel\/runtime|fflate|@monogrid)\//

export default defineConfig(({ mode }) => {
  const modelHashes = hashModels()
  const visionHash = hashHandVision()
  return {
    base: '/',
    define: {
      __MODEL_HASHES__: JSON.stringify(modelHashes),
      __HAND_VISION_HASH__: JSON.stringify(visionHash),
      __SOFTLAB_FIGURES__: JSON.stringify(softlabFigures()),
    },
    plugins: [react(), hashedStaticAssetsPlugin(modelHashes, visionHash)],
    build: {
      rollupOptions: {
        output: {
          // What a named chunk needs stays out of it unless named too: the first page would otherwise load the books with it.
          onlyExplicitManualChunks: true,
          manualChunks(id) {
            if (id.includes('/src/pip/tutor/intentModel.json')) return 'pip-intent-model'
            if (id.includes('/src/pip/quiz/bank/')) return 'pip-quiz-bank'
            if (
              id.includes('/src/shared/content/') ||
              id.includes('/src/pip/library/booksData') ||
              id.includes('/src/pip/library/libraryRuntime') ||
              id.includes('/src/pip/library/search') ||
              id.includes('/src/pip/library/passages') ||
              id.includes('/src/pip/library/synonyms')
            ) {
              return 'pip-books-library'
            }
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/scheduler/')) {
              return 'vendor-react'
            }
            if (THREE_AND_ITS_NEEDS.test(id)) return 'vendor-three'
            if (id.includes('node_modules/lucide-react/')) return 'vendor-icons'
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      proxy: { '/api/': 'http://127.0.0.1:' + (loadEnv(mode, '.', 'API_PORT').API_PORT || 4174) },
    },
  }
})
