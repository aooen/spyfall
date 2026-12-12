import type { BunPlugin } from 'bun'
import { compile, compileModule } from 'svelte/compiler'

/** Compile the same components for the browser bundle and server-side rendering tests. */
export function sveltePlugin(generate: 'client' | 'server'): BunPlugin {
  return {
    name: 'svelte',
    setup(build) {
      const transpiler = new Bun.Transpiler({
        loader: 'ts',
        target: generate === 'client' ? 'browser' : 'bun',
      })
      build.onLoad({ filter: /\.svelte\.ts$/ }, async ({ path }) => {
        const src = await transpiler.transform(await Bun.file(path).text())
        return { contents: compileModule(src, { filename: path, generate }).js.code, loader: 'js' }
      })
      build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => {
        const { js } = compile(await Bun.file(path).text(), {
          filename: path,
          generate,
          css: 'injected',
          dev: false,
        })
        return { contents: js.code, loader: 'js' }
      })
    },
  }
}
