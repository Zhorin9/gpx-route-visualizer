import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // MapLibre's worker imports a shared chunk, so it is built as a module.
  worker: { format: 'es' },
  build: {
    // MapLibre alone is about 1070 kB and can't be split; the app's own file is just above that.
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      // React and Konva change far less often than the app, so they stay cached across releases.
      output: { manualChunks: (id) => (/node_modules\/(react|react-dom|react-konva|react-reconciler|scheduler|konva)\//.test(id) ? 'vendor' : undefined) },
    },
  },
  // Not the copies of the project in .claude/worktrees.
  test: { dir: 'src', css: { include: [/\?raw$/] }, setupFiles: ['src/testSetup.ts'] },
})
