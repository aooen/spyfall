import { matchLocale, messages } from '../i18n'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { docsHandler } from './docs'
import { createApp } from './app'

const dbPath = process.env.DB_PATH || 'data/spyfall.sqlite'
if (!existsSync(dirname(dbPath))) mkdirSync(dirname(dbPath), { recursive: true })
const { app, prefix, drain, close } = createApp({
  dbPath,
  basePath: process.env.BASE_PATH,
  mcpKey: process.env.MCP_ENABLED === 'true' ? (process.env.MCP_API_KEY ?? '') : undefined,
})
const template = await Bun.file('dist/index.html').text()
const fallback = matchLocale(
  process.env.PUBLIC_DEFAULT_LOCALE || (await Bun.file('dist/default-locale.txt').text()),
)
app.get(prefix + '/', (c) => {
  const locale = matchLocale(c.req.header('accept-language') ?? '', fallback)
  const strings = messages(locale)
  c.header('Vary', 'Accept-Language')
  c.header('Content-Language', locale)
  return c.html(
    template
      .replace('lang=""', `lang="${locale}"`)
      .replace('<title>Spyfall</title>', () => `<title>${Bun.escapeHTML(strings.pageTitle)}</title>`)
      .replace('Enable JavaScript to play.', () => Bun.escapeHTML(strings.noScript)),
  )
})
for (const name of [
  'main.js',
  'style.css',
  'pretendard.woff2',
  'mark.svg',
  'agent.svg',
  'skyline.svg',
  'licenses.txt',
]) {
  const file = Bun.file('dist/' + name)
  if (!(await file.exists())) throw new Error('Missing dist/' + name + '. Run bun run build first.')
  const etag = '"' + Bun.hash(await file.bytes()).toString(16) + '"'
  const headers = {
    ETag: etag,
    'Cache-Control': name.endsWith('.woff2') ? 'public, max-age=604800' : 'public, no-cache',
  }
  app.get(prefix + '/' + name, (c) =>
    c.req.header('If-None-Match') === etag
      ? new Response(null, { status: 304, headers })
      : new Response(file, { headers }),
  )
}
const docs = await docsHandler(prefix)
app.get(prefix + '/docs', docs)
app.get(prefix + '/docs/*', docs)
const server = Bun.serve({
  hostname: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 3000),
  idleTimeout: 30,
  fetch: app.fetch,
})
console.log('Spyfall · ' + new URL(prefix + '/', server.url))

let stopping = false
async function shutdown() {
  if (stopping) return
  stopping = true
  // Release long polls before waiting for requests that are using SQLite.
  drain()
  const timeout = setTimeout(() => void server.stop(true), 5000)
  try {
    await server.stop()
  } finally {
    clearTimeout(timeout)
    close()
  }
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
