// @vitest-environment node
import { it, expect } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { guide } from '../server/guide.mjs'
import { skillFiles, skillName } from '../scripts/archive.mjs'

it('ships usable internal guide links and the reviewed standalone Skill on static sites', async () => {
  const assets = new Map()
  const plugin = guide(process.cwd())
  await plugin.generateBundle.call({ emitFile: ({ fileName, source }) => assets.set(fileName, source) })
  const bundle = 'guide/' + skillName + '.zip'
  expect(assets.get('guide/docs/ai.html')).toContain('href="/' + bundle + '"')
  for (const page of ['guide/index.html', 'guide/README.en.html']) {
    expect(assets.get(page)).toContain('<title>OneContent Editor</title>')
    expect(assets.get(page)).toContain('git clone https://github.com/hk029/one-content-editor.git')
  }
  expect(assets.get('guide/index.html')).toContain('/guide/docs/images/files.jpg')
  expect(assets.has('guide/source.zip')).toBe(false)
  for (const [key, html] of assets) {
    if (!key.endsWith('.html')) continue
    for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g))
      expect(html, key + ' → ' + anchor).toContain('id="' + decodeURIComponent(anchor) + '"')
    for (const [, href] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
      const path = href.slice(1).split('#')[0]
      if (!path) continue
      if (path.startsWith('guide/'))
        expect(assets.has(path === 'guide/' ? 'guide/index.html' : path), key + ' → ' + path).toBe(true)
      else expect((await readFile(join('public', path))).length).toBeGreaterThan(0)
    }
  }
  const skill = unzipSync(assets.get(bundle))
  expect(Object.keys(skill)).toHaveLength(skillFiles.length)
  for (const [name, disk] of skillFiles) {
    expect(Buffer.from(skill[skillName + '/' + name]).equals(await readFile(disk)), name).toBe(true)
  }
  expect(skill[skillName + '/scripts/one-content-editor.mjs']).toBeDefined()
  expect(skill[skillName + '/scripts/setup.mjs']).toBeDefined()
  expect(skill[skillName + '/LICENSE']).toBeDefined()
})
