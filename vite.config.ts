import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'

/** SINGLE=1 packs everything into one HTML file that also opens straight from disk */
const single = process.env.SINGLE === '1'

/** The single file has no neighbours: drop the manifest, carry the icon along */
const alone = {
  name: 'alone',
  transformIndexHtml: (html: string) =>
    html
      .replace(/\s*<link rel="manifest"[^>]*>/, '')
      .replace('./icon.svg', `data:image/svg+xml,${encodeURIComponent(readFileSync('public/icon.svg', 'utf8').trim())}`),
}

export default defineConfig({
  base: './',
  plugins: [react(), ...(single ? [alone, viteSingleFile({ removeViteModuleLoader: true })] : [])],
  publicDir: single ? false : 'public',
  build: {
    outDir: single ? 'dist-single' : 'dist',
    target: 'es2022',
    chunkSizeWarningLimit: 900,
  },
  test: { include: ['tests/**/*.test.ts'] },
})
