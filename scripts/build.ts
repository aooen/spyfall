import './locales'
import { sveltePlugin } from './svelte'
import { mkdir, copyFile, cp } from 'node:fs/promises'
import { $ } from 'bun'
import { skyline } from './skyline'

const fallback = process.env.PUBLIC_DEFAULT_LOCALE || 'en'
await mkdir('dist', { recursive: true })
const output = await Bun.build({
  entrypoints: ['./client/main.ts'],
  outdir: './dist',
  target: 'browser',
  env: 'PUBLIC_*',
  define: { 'process.env.PUBLIC_DEFAULT_LOCALE': JSON.stringify(fallback) },
  minify: true,
  conditions: ['svelte', 'browser'],
  plugins: [sveltePlugin('client')],
})
if (!output.success) throw new AggregateError(output.logs, 'Svelte build failed')
await $`bun --bun run tailwindcss -i ./client/style.css -o ./dist/style.css --minify`
await cp('client/public', 'dist', { recursive: true })
await Bun.write('dist/default-locale.txt', fallback)
await Bun.write('dist/skyline.svg', skyline())
await copyFile(
  'node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2',
  'dist/pretendard.woff2',
)
const notices = [
  'LICENSE',
  'assets/LICENSE-spyfall.txt',
  'node_modules/hono/LICENSE',
  'node_modules/pretendard/dist/LICENSE.txt',
  'node_modules/@modelcontextprotocol/sdk/LICENSE',
  'node_modules/zod/LICENSE',
  'node_modules/@lucide/svelte/LICENSE',
  'node_modules/svelte/LICENSE.md',
]
await Bun.write(
  'dist/licenses.txt',
  (await Promise.all(notices.map((file) => Bun.file(file).text()))).join('\n\n'),
)
