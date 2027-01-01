import { strict as assert } from 'node:assert'
import { posix } from 'node:path'
import { parse } from 'yaml'
import { pkg, raw, skill, sourceFiles, text } from './paths.mjs'

export async function validate() {
  const files = await sourceFiles()
  const known = new Set(files)
  assert.equal(pkg.license, 'AGPL-3.0-only')
  assert.equal(pkg.private, true, 'Use a reviewed source archive, not npm publish')
  assert.match(pkg.version, /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/)
  const lock = JSON.parse(await text('package-lock.json'))
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.packages[''].name, pkg.name)
  assert.equal(lock.version, pkg.version)
  assert.equal(lock.packages[''].license, pkg.license)
  for (const [name, p] of Object.entries(lock.packages)) {
    if (!name) continue
    assert(
      p.resolved?.startsWith('https://registry.npmjs.org/') && p.integrity,
      'Dependency must be public and locked: ' + name
    )
  }
  for (const path of [
    'LICENSE',
    'README.md',
    'README.en.md',
    'THIRD_PARTY_NOTICES.md',
    'licenses/third-party.txt',
    'public/examples/welcome.md',
    'public/examples/markdown.md',
    'public/examples/map.png',
    'public/examples/snow.png',
    'docs/images/snow.svg',
    'docs/images/editor.jpg',
    'docs/images/wechat.jpg',
    'docs/images/code.jpg',
    'docs/images/blocks.jpg',
    'docs/images/cover.jpg',
    'docs/images/crop.jpg',
    'docs/images/image-storage.jpg',
    'docs/images/files.jpg',
    'docs/ai.md',
    'docs/images/cards.jpg',
    'docs/images/compare.jpg',
    'src/extensions/enabled.ts',
    'src/extensions/sunrise.ts',
    'server/imageService.mjs',
    'server/workspace.mjs',
    'server/loopback.mjs',
    'src/workspace/FileManager.tsx',
    'scripts/local.mjs',
    'skills/' + skill + '/scripts/one-content-editor.mjs',
    'skills/' + skill + '/scripts/setup.mjs',
    'skills/' + skill + '/references/files.md',
    'skills/' + skill + '/SKILL.md',
    'skills/' + skill + '/agents/openai.yaml',
    '.github/workflows/ci.yml',
  ])
    assert(known.has(path), 'Missing ' + path)
  assert((await text('LICENSE')).includes('GNU AFFERO GENERAL PUBLIC LICENSE'))
  const skillPath = 'skills/' + skill + '/'
  const metadata = parse((await text(skillPath + 'SKILL.md')).split('---')[1])
  assert(metadata.name === skill && metadata.description.length > 15)
  const ui = parse(await text(skillPath + 'agents/openai.yaml'))
  assert(ui.interface.default_prompt.includes('$' + skill))

  for (const file of files) {
    if (file.endsWith('.jpg')) {
      const data = await raw(file)
      assert(data[0] === 255 && data[1] === 216 && data.length > 10000, file)
      continue
    }
    if (file.endsWith('.png')) {
      assert.equal((await raw(file)).subarray(1, 4).toString(), 'PNG', file)
      continue
    }
    const source = await text(file)
    assert(!/[\x00]/.test(source), 'Binary data outside media list: ' + file)
    assert(!/(?:\/Users\/|\/home\/|[a-z]:\\Users\\)[^/\s\\]+[/\\]/i.test(source), 'Local path: ' + file)
    assert(
      !/(?:-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY|(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{30,}|sk-[a-zA-Z0-9_-]{36,})/.test(
        source
      ),
      'Potential secret: ' + file
    )
    if (file.endsWith('.svg')) {
      assert(
        !/<script\b|<foreignObject\b|on[a-z]+\s*=|(?:href|src)=["'](?!#)/i.test(source),
        'External or active SVG: ' + file
      )
    }
    if (file.endsWith('.md')) {
      const prose = source.replace(/^\s*```[^\n]*\n[\s\S]*?^\s*```\s*$/gm, '').replace(/`[^`\n]+`/g, '')
      for (const [, link] of prose.matchAll(/\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)) {
        if (/^(https?:|mailto:|#)/.test(link)) continue
        const path = posix.normalize(posix.join(posix.dirname(file), decodeURIComponent(link.split('#')[0])))
        assert(
          known.has(path) || files.some((name) => name.startsWith(path.replace(/\/$/, '') + '/')),
          `Broken link in ${file}: ${path}`
        )
        if (file.startsWith(skillPath))
          assert(path.startsWith(skillPath), 'Skill reference cannot leave the bundle')
      }
    }
    if (file.startsWith('src/') || file === 'index.html') {
      for (const [, path] of source.matchAll(/["']\/((?:art|examples)\/[\w./-]+)["']/g))
        assert(known.has('public/' + path), 'Missing public asset ' + path)
    }
  }
  console.log(`Validated ${files.length} files, documentation links, skill metadata and public assets.`)
  return files
}
export const checkedFiles = await validate()
