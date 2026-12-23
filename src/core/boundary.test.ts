import { expect, it } from 'vitest'

const SOURCES: Record<string, string> = import.meta.glob(['/src/{core,store,utils}/**/*.{ts,tsx}', '!/src/**/*.test.*'], { query: '?raw', import: 'default', eager: true })

// They put the store together from the features' slices, types and defaults.
const ASSEMBLY = ['/src/store/useAppStore.ts', '/src/store/types.ts', '/src/store/document.ts']

it('the core imports nothing from the features or the components', () => {
  expect(Object.keys(SOURCES)).toEqual(expect.arrayContaining(ASSEMBLY))
  const wrong = Object.entries(SOURCES)
    .filter(([file]) => !ASSEMBLY.includes(file))
    .flatMap(([file, source]) => [...source.matchAll(/(?:from|import|import\()\s*'(\.[^']*\/(?:features|components)\/[^']*)'/g)].map((m) => `${file} <- ${m[1]}`))
  expect(wrong).toEqual([])
})
