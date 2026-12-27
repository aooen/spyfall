import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Hono } from 'hono'
import { docsHandler } from '../server/docs'

test('the same docs build serves root and nested deployments', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'spyfall-docs-'))
  try {
    await Bun.write(
      join(dir, 'index.html'),
      '<script>bootstrap()</script><a href="/__spyfall_docs__/ko/">한국어</a>',
    )
    await Bun.write(join(dir, 'ko/index.html'), '빠른 시작')
    await Bun.write(join(dir, 'assets/runtime.js'), 'const base = "/__spyfall_docs__/"')
    for (const prefix of ['', '/games/spy']) {
      const app = new Hono()
      const docs = await docsHandler(prefix, dir)
      const base = prefix + '/docs'
      app.get(base, docs)
      app.get(base + '/*', docs)
      const redirect = await app.request(base + '?ref=home')
      expect(redirect.status).toBe(308)
      expect(redirect.headers.get('location')).toBe(base + '/?ref=home')
      const home = await app.request(base + '/')
      expect(home.headers.get('content-security-policy')).toContain("'sha256-")
      expect(await home.text()).toContain(`href="${base}/ko/"`)
      expect(await (await app.request(base + '/ko/')).text()).toBe('빠른 시작')
      const script = await app.request(base + '/assets/runtime.js')
      expect(script.headers.get('content-type')).toContain('javascript')
      expect(await script.text()).toContain(`"${base}/"`)
      expect((await app.request(base + '/missing')).status).toBe(404)
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
