import { createHash } from 'node:crypto'
import { readFile, readdir } from 'node:fs/promises'
import type { Plugin } from 'vite'

const assetPattern = /\.(js|css|webmanifest|png|webp|woff2)$/
const publicDirectory = new URL('../public/', import.meta.url)

export function pwa(): Plugin {
  return {
    name: 'clearday-pwa',
    apply: 'build',
    async generateBundle(_options, bundle) {
      if (this.environment.name !== 'client') return
      const template = await readFile(new URL('./sw.template.js', import.meta.url), 'utf8')
      const staticAssets = (await readdir(publicDirectory)).filter((file) => assetPattern.test(file)).sort()
      const builtAssets = Object.keys(bundle).filter((file) => assetPattern.test(file)).sort()
      const hash = createHash('sha256').update(template).update(builtAssets.join('\n'))
      for (const file of staticAssets) hash.update(await readFile(new URL(file, publicDirectory)))
      const assets = ['/', ...[...staticAssets, ...builtAssets].map((file) => `/${file}`)]
      const source = template.replace('__CACHE_VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE_ASSETS__', JSON.stringify(assets))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}
