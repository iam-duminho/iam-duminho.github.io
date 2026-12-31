import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Relative URLs work on both <user>.github.io and <user>.github.io/<repo>/.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
  test: { include: ['tests/**/*.test.ts'] },
})
