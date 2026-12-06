import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
// Cross-origin isolation lets WebAssembly use several threads (the photo cutout runs several times faster).
// credentialless, not require-corp: tiles, geocoding and weather from other hosts still load, just without cookies.
// Safari doesn't know credentialless and stays unisolated: the cutout runs there on one thread, slower but the same.
// It applies to the whole app: a later popup that needs window.opener, or a credentialed cross-origin embed, would break.
// Production sends the same headers from public/_headers.
const ISOLATION = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' }

// On every response, workers included: Vite's own `server.headers` skips transformed modules, and a worker
// script without the header is refused in an isolated page (MapLibre's map would stay empty).
const isolate = (server: { middlewares: Connect.Server }) => {
  server.middlewares.use((_req, res, next) => {
    for (const [name, value] of Object.entries(ISOLATION)) res.setHeader(name, value)
    next()
  })
}
const isolation: Plugin = { name: 'cross-origin-isolation', configureServer: isolate, configurePreviewServer: isolate }

export default defineConfig({
  plugins: [react(), isolation],
  resolve: {
    alias: [
      // onnxruntime-web's default build carries the asyncify runtime's loader and so pulls in its 25.6 MiB WebAssembly,
      // over Cloudflare Pages' 25 MiB limit for a file. This build (the package's own "use-extern-wasm" variant) takes
      // both from env.wasm.wasmPaths instead, which the cutout worker points at the plain 14 MiB build.
      { find: /^onnxruntime-web\/webgpu$/, replacement: fileURLToPath(new URL('./node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs', import.meta.url)) },
    ],
  },
  // MapLibre's worker imports a shared chunk, so it is built as a module.
  worker: { format: 'es' },
  build: {
    rollupOptions: {
      // React and Konva change far less often than the app, so they stay cached across releases.
      output: { manualChunks: (id) => (/node_modules\/(react|react-dom|react-konva|react-reconciler|scheduler|konva)\//.test(id) ? 'vendor' : undefined) },
    },
  },
  test: { css: { include: [/\?raw$/] }, setupFiles: ['src/testSetup.ts'] },
})
