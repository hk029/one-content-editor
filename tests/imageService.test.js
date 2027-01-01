// @vitest-environment node
import { beforeAll, afterAll, it, expect } from 'vitest'
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createServer } from 'node:http'
import { imageMiddleware } from '../server/imageService.mjs'

let temp, server, origin, photo
beforeAll(async () => {
  temp = await mkdtemp(join(tmpdir(), 'layout-test-'))
  photo = await readFile(new URL('../public/examples/map.png', import.meta.url))
  const handle = imageMiddleware({ root: temp })
  server = createServer((req, res) => handle(req, res, () => res.writeHead(404).end()))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = 'http://127.0.0.1:' + server.address().port
})
afterAll(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  if (temp) await rm(temp, { recursive: true, force: true })
})
function send(action, path, extra = {}) {
  return fetch(origin + '/__studio/images/' + action, {
    method: 'POST',
    body: photo,
    headers: {
      'Content-Type': 'image/png',
      Origin: origin,
      'X-Studio-Images': '1',
      'X-Studio-Path': encodeURIComponent(path),
      ...extra,
    },
  })
}
it('requires the current loopback origin and image-service header', async () => {
  expect((await send('info', '')).status).toBe(200)
  expect((await send('info', '', { Origin: 'https://example.org' })).status).toBe(403)
  expect((await send('info', '', { 'X-Studio-Images': '' })).status).toBe(403)
})
it('writes a new file once and preserves its contents', async () => {
  expect((await send('folder', '配图/map.png')).status).toBe(200)
  expect((await send('folder', '配图/map.png')).status).toBe(400)
  expect(await readFile(join(temp, '配图', 'map.png'))).toEqual(photo)
})
it('rejects invalid image types and paths before writing', async () => {
  const before = await readdir(temp)
  for (const path of ['bad.jpg', '../file.png', '/outside.png', 'bad:name.png'])
    expect((await send('folder', path)).status).toBe(400)
  expect((await send('folder', 'map.png', { 'Content-Type': 'image/jpeg' })).status).toBe(400)
  expect(await readdir(temp)).toEqual(before)
})
