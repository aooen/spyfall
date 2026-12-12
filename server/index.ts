import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createApp } from './app'

const dbPath = process.env.DB_PATH || 'data/spyfall.sqlite'
if (!existsSync(dirname(dbPath))) mkdirSync(dirname(dbPath), { recursive: true })
const { app } = createApp({ dbPath })
for (const name of [
  'index.html',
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
  app.get('/' + (name === 'index.html' ? '' : name), (c) =>
    c.req.header('If-None-Match') === etag
      ? new Response(null, { status: 304, headers })
      : new Response(file, { headers }),
  )
}
const server = Bun.serve({
  hostname: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT || 3000),
  idleTimeout: 30,
  fetch: app.fetch,
})
console.log('Spyfall · ' + server.url)
