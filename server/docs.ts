import { createHash } from 'node:crypto'
import type { Handler } from 'hono'

// Docusaurus inlines its theme bootstrap. Allow only those inline scripts in
// our own compiled HTML, keeping the game's stricter policy on other routes.
function contentPolicy(html: string) {
  const hashes = Array.from(
    html.matchAll(/<script\b[^>]*>([^]*?)<\/script>/gi),
    ([, code]) => "'sha256-" + createHash('sha256').update(code).digest('base64') + "'",
  )
  return `default-src 'self'; script-src 'self' ${hashes.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'`
}

// Resolve the build-time Docusaurus base URL once at startup. Only generated
// files are addressable. Request paths never become filesystem paths.
export async function docsHandler(prefix: string, dir = 'website/build'): Promise<Handler> {
  const base = prefix + '/docs'
  const resources = new Map<string, () => Response>()
  if (await Bun.file(dir + '/index.html').exists()) {
    for await (const path of new Bun.Glob('**/*').scan({ cwd: dir, onlyFiles: true })) {
      const file = Bun.file(dir + '/' + path)
      const body = /\.(html|js|css|json|xml)$/.test(path)
        ? (await file.text()).replaceAll('/__spyfall_docs__/', base + '/')
        : file
      const headers = new Headers({ 'Content-Type': file.type, 'Cache-Control': 'public, no-cache' })
      if (path.endsWith('.html') && typeof body === 'string') {
        headers.set('Content-Security-Policy', contentPolicy(body))
      }
      const route = base + '/' + path.replaceAll('\\', '/').replace(/index\.html$/, '')
      resources.set(route, () => new Response(body, { headers }))
    }
  }
  return (c) => {
    const route = c.req.path
    if (resources.has(route + '/')) return c.redirect(route + '/' + new URL(c.req.url).search, 308)
    return resources.get(route)?.() ?? c.notFound()
  }
}
