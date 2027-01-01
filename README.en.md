![OneContent Editor · One Content, Many Formats.](docs/images/banner.svg)

# OneContent Editor

**One Content, Many Formats.** Write in Markdown, copy a styled article into WeChat Official Accounts, or export the same draft as a set of Xiaohongshu cards. Work locally with six built-in themes, a cover designer and live previews. The interface and examples are in Simplified Chinese.

**Bring your own AI agent.** The bundled [Agent Skill](skills/one-content-editor-skill/SKILL.md) lets an agent add a draft, design a custom theme or adjust just one quote color. Changes to linked Markdown and CSS files appear in the editor. The editor itself requires no model or API key.

[中文](README.md) · [User guide](docs/guide.md) · [Local files and AI](docs/ai.md) · [Theme development](docs/plugins.md) · [Contributing](CONTRIBUTING.md) · [GitHub](https://github.com/hk029/one-content-editor)

![OneContent Editor with an illustrated cover and article styles panel](docs/images/editor.jpg)

## Start locally

Use Node.js 22.12 or later. If you have already unpacked the [source ZIP](https://github.com/hk029/one-content-editor/archive/refs/heads/main.zip), open its folder and start with `npm ci`.

```sh
git clone https://github.com/hk029/one-content-editor.git
cd one-content-editor
npm ci
npm run local
```

Open [127.0.0.1:4176](http://127.0.0.1:4176/). No account or upload service is required. A short [illustrated story](public/examples/welcome.md) opens on the first visit. The document menu also includes a [Markdown test draft](public/examples/markdown.md) with tables, math, fenced Markdown, TypeScript, diff and a local image.

| UI label | What it does |
| --- | --- |
| 本地文件 | Link a local article, follow changes to a CSS file or save your current article or theme to a new file. |
| 文档列表 · 新建文档 | Find a draft by ID or title, or create a new one. |
| 文章样式 · 对比 6 套 | Compare six article themes with the same excerpt. Select a preview to apply it, or a swatch to copy its HEX value. |
| 组件 | Select a heading, quote, image or inline mark in the document and change the default appearance of that component. |
| 编辑封面 · 换整张封面 | Change the cover template or replace the entire design with a cropped photo. |
| 复制到公众号 | Copy styled HTML. Export the cover separately. Review the pasted result because destination editors may rewrite CSS and images. |
| 小红书多图 · 导出全部图片 | Check page breaks, choose the image size and download numbered PNGs in a ZIP. |

![All six themes compared with real article text and seven palette roles](docs/images/compare.jpg)

Built-in designs are read-only. The first style change creates a personal template. Further edits to that template are saved in place. Use **复制** to branch before editing. CSS files contain article styles. Cover artwork and draft content stay separate.

## Edit with an agent

`npm run local -- "/path/to/articles"` starts the editor and file service on loopback. New installations use `~/Documents/OneContent Editor` by default. The folder is created on the first write. If only the previous default folder exists, the editor keeps using it. Use a dedicated folder on a trusted computer.

Keep it running and start a second terminal in the repository.

```sh
npm run ai -- demo
npm run ai -- theme "themes/coast.css" --primary "#146648" --paper "#fffaf2"
npm run ai -- color "themes/coast.css" quote "#80532a"
```

Each new file comes with an `open` link. For the demo, open the Markdown link first and choose **打开并关联**. Then open the CSS link and choose **关联样式**. The link selects a file for review. It never grants access on its own.

![Linked Markdown and CSS files in the local file manager](docs/images/files.jpg)

- **打开 Markdown** imports a copy. Linked Markdown reads and writes the original. New relative images are saved with the linked document.
- Existing CSS follows edits on disk. Use **另存主题** to save a new two-way CSS file. When both sides change, **保留两份** saves a detached browser copy before loading the disk version.
- Download the Skill from **文稿菜单 → AI 与本地文件**. It includes a standalone Node client. See the [command guide](skills/one-content-editor-skill/references/files.md). Your agent's privacy settings apply to data it receives.
- A static deployment has no file proxy. To disable it during development set `WORKBENCH_FILES=off`.

## Data and backups

The browser keeps drafts and media in IndexedDB, scoped to the browser profile and origin. Returning to the same address resumes the last document. An ID in the URL does not grant access to a draft stored elsewhere. Download **文稿和配图** before changing browsers. Save the cover and article CSS separately.

Local images stay in the draft by default. An optional local directory, PicGo, Qiniu Kodo, Lsky Pro or a custom endpoint can receive new images after configuration. Remote images in an article may contact their host when rendered. Never expose the development or preview server publicly.

![The cards view includes the editor, pagination preview and settings](docs/images/cards.jpg)

## Development

- `npm test` runs the test suite. `npm run verify` also checks types, builds the web app and verifies the source manifest and license inventory.
- `npm run package:source` writes verified source and [Agent Skill](skills/one-content-editor-skill/SKILL.md) archives and their SHA-256 checksums to `artifacts/`.
- `npm run build:share` builds the community version with a matching downloadable source archive. It does not publish anything.
- `npm run preview` serves the last regular build at [127.0.0.1:42868](http://127.0.0.1:42868/). This port has its own browser storage.

Follow the [architecture guide](docs/architecture.md) to locate modules. The [example extension](docs/examples/extension.ts) can be selected via `WORKBENCH_PLUGINS` at build time. Only use code you trust. It runs with the same permissions as the application.

## License

[GNU AGPL-3.0-only](LICENSE) permits commercial use and carries source obligations when conveying the program and, for modified versions, when users interact with it remotely. See the license for the exact terms. Your independently authored content remains yours.

[Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Artwork and examples](docs/assets.md) · [Release checklist](docs/release.md)
