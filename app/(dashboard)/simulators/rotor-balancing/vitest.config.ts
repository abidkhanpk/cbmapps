import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root: rootDir,
  test: {
    environment: 'node',
    include: ['**/__tests__/**/*.test.ts?(x)'],
  },
})
