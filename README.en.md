![OneContent Editor · One Content, Many Formats.](docs/images/banner.svg)

# OneContent Editor

**Write in Markdown. Copy a formatted WeChat article in one click. Export the same draft as a set of Xiaohongshu cards.**

Edit the text, images and styles in one draft. The article and paginated cards update as you type, and the cover can follow your title. OneContent Editor runs locally and includes an illustrated essay with a Markdown proof sheet. The interface and sample articles are in Simplified Chinese.

[Quick start](#quick-start) · [Agent setup and examples](docs/ai.md) · [User guide](docs/guide.md) · [Themes and plugins](docs/plugins.md) · [中文](README.md)

## 01　Copy the entire formatted article into WeChat

Click **复制到公众号** in the top right of the writing area, then paste into the body field of WeChat Official Accounts with `⌘ V` or `Ctrl V`. You can copy the whole article without selecting it first or formatting each paragraph again.

The [sample essay](public/examples/welcome.md) explores a snowy evening on West Lake through the eyes of the writer Zhang Dai. Look for the pale background behind the quotation, the red emphasis, the illustration and its caption on both sides.

![The editor on the left and a local rendering of its unmodified clipboard HTML on the right](docs/images/wechat.jpg)

The right pane shows a local preview of the clipboard HTML. Enter the publication title and upload the cover separately. Check the WeChat preview for platform changes to images, code and formulas.

## 02　Edit directly on the page

Click a paragraph to edit it. Type `##` and a space for a subheading. Select a phrase and press `⌘ B` or `Ctrl B` to make it bold. Move to the next paragraph and the completed one displays in your chosen style. The editor and the WeChat clipboard share the same formatting rules.

- Navigate by outline, find and replace across the article, or switch to Markdown source with `⌘ /` or `Ctrl /`.
- Write tables, footnotes, formulas, nested lists and syntax-highlighted code. Markdown inside fences stays literal and diff lines show additions and removals.
- Each document gets an ID. Reopen the last draft automatically or find another one by title or ID.

Choose **文稿菜单 → 打开示例文稿** to open a fresh copy of the essay, including a proof sheet with headings, a table, a formula and a diff. Choose **Markdown 排版测试** for the [syntax reference](public/examples/markdown.md), with markup and rendered examples side by side.

![Literal Markdown in a code fence with highlighted additions and deletions in a diff](docs/images/code.jpg)

## 03　Compare six themes with your own words

Open **文章样式 → 对比 6 套**. Every tile previews the same excerpt. Click a preview to apply it or a swatch to copy its color.

![Six article themes compared with the same headings, paragraphs and quotes](docs/images/compare.jpg)

| Start with | Suited to |
| --- | --- |
| 阅读手记 · 墨色随笔 | Reading notes and essays, with serif headings, centered quotes or red accents |
| 简白纪事 · 技术笔记 | Product news and tutorials, with compact paragraphs or blue headings and dark code blocks |
| 绿金专栏 | A recurring column with numbered sections and fine table rules |
| 晴橘手账 | Travel journals and everyday notes with orange labels and warm quotes |

Each theme lets you change the typeface, body size, line height, letter spacing, paragraph spacing and the sizes of three heading levels. Change or reset any of seven colors independently, from the main accent and headings to text, emphasis, quotes, highlights and paper.

![Live article preview alongside its palette, CSS controls and typography settings](docs/images/editor.jpg)

The first change to a built-in theme creates a personal template. Rename it to reuse it later. Personal templates save changes in place, so use **复制** to keep a second version. You can also [ask an agent to design a theme](docs/ai.md) or [edit CSS directly](docs/examples/coastal.css).

## 04　Mix headings, quotes, highlights and code styles

Open **文章样式 → 组件**, then click the part of the article you want to style. The panel shows choices for that type of content. In the example below, the serif type and red accents stay in place while the quotation gets a soft background.

![A selected quotation with style choices in the sidebar](docs/images/blocks.jpg)

There are **90 choices across 11 component types**, counting each heading level separately.

| Component | Choices | Example |
| --- | --- | --- |
| H1, H2 and H3 | 13, 20 and 13 | Centered serif title, numbered sections and small left-accent headings |
| Paragraphs and quotes | 4 and 14 | First-line indents with a centered pull quote or a shaded note |
| Bold text and highlights | 4 and 5 | Reversed bold text with rounded labels |
| Inline code and code blocks | 5 each | Light inline code with navy, graphite or warm paper blocks |
| Images and tables | 4 and 3 | Photo frames with three-rule or striped tables |

A choice sets the template default for that component. To keep the opening quote centered, select it and click **固定此处** first, then change another quote to use a shaded background.

## 05　Turn one draft into a Xiaohongshu carousel

Click **小红书多图** to keep the draft on the left and see paginated cards on the right. Edit a sentence or insert an image and watch the pages reflow. Switch back to writing to copy the same article into WeChat.

![The illustrated essay with a live preview of page two and card settings](docs/images/cards.jpg)

1. Choose 青屿, 暖纸 or 深海. Optionally include a cover and page numbers.
2. Pick **3∶4** (1080 × 1440), **4∶5** (1080 × 1350), **1∶1** (1080 × 1080) or a custom size. Adjust the font, text size, line spacing and margins.
3. Download one PNG or use **导出全部图片** to get a ZIP of numbered PNG files.

## 06　Generate a WeChat cover or crop your own artwork

The cover reads your article title, subtitle and author. Click **编辑封面** to compare five layouts. You can give the cover a separate title or insert a line break without changing the article title.

![Five cover templates with editable text and illustration controls](docs/images/cover.jpg)

Choose **替换模板图** to keep the layout and change the illustration. Choose **换整张封面** below the cover to upload a finished design or photo. Drag to frame it, zoom and export a PNG.

![Cropping the West Lake illustration to the WeChat banner ratio](docs/images/crop.jpg)

The crop tool supports **2.35∶1** for WeChat, plus 1∶1, 16∶9, 4∶3, 3∶4, 4∶5 and 9∶16.

## 07　Save pasted images locally or use your own image host

Paste a screenshot or drop in a file. Select an image to replace it, edit its caption or remove it. Drag a corner to scale proportionally or an edge to resize one dimension.

| Workflow | Where new images go |
| --- | --- |
| Browser drafts | Local browser storage by default |
| Linked Markdown in Obsidian or Typora | Relative image files saved alongside the article on disk |
| 本机目录 | A folder you choose or the local image library |
| 上传图床 | PicGo, Qiniu Kodo, Lsky Pro or a custom HTTP endpoint |

![Choosing between browser storage, a local folder and an image host](docs/images/image-storage.jpg)

Open **图片保存与图床** in the bottom bar to set the destination. Automatic upload applies to newly inserted or replaced images. Existing images stay where they are. [Image settings and backups](docs/guide.md)

## Quick start

Install [Node.js](https://nodejs.org/) 22.12 or later. On first launch, [the local editor](http://127.0.0.1:4176/) opens with an [illustrated essay and Markdown proof sheet](public/examples/welcome.md).

```sh
git clone https://github.com/hk029/one-content-editor.git
cd one-content-editor
npm ci
npm run local
```

If you downloaded the [source ZIP](https://github.com/hk029/one-content-editor/archive/refs/heads/main.zip), open the extracted directory containing `package.json` and start with `npm ci`. Next time just run `npm run local`. Use `npm run local -- "/path/to/articles"` for an existing writing folder.

## Install the Skill and let your agent get started

You can start with only Git, Node.js and a local agent. Install the Skill with the [Skills CLI](https://github.com/vercel-labs/skills) and select your agent.

```sh
npx skills add hk029/one-content-editor --skill one-content-editor-skill -g
```

Try this in an agent that can run commands on your computer.

> Use $one-content-editor-skill to set up and open OneContent Editor. Reuse my existing copy if available. Otherwise clone the project, install dependencies and build it. Open the example and return the local link.

Then ask for a cream background, green subheadings and terracotta emphasis. Once the CSS file is linked, ask the agent to darken only the quote color. The preview follows changes to the file.

![A Markdown draft linked for two-way editing and an existing CSS file followed for live updates](docs/images/files.jpg)

The editor requires no model key. Your chosen agent handles AI requests. [Setup, sample prompts and file sync](docs/ai.md) · [Skill commands](skills/one-content-editor-skill/references/files.md)

## Backups and development

- **Drafts** are stored per browser and origin. Download **文稿和配图** before switching browsers or ports, or clearing site data. Save cover images and theme CSS separately. [Security](SECURITY.md)
- **Theme packs** can live in a separate local folder or repository. The same editor and Skill work with community themes and [external plugins](docs/plugins.md).
- **Development** uses `npm run verify` for tests, types, build and packaging checks. `npm run package:source` creates source and Skill archives with checksums. `npm run build:share` builds a static site with matching source downloads. [Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Release checklist](docs/release.md) · [Changes](CHANGELOG.md)

## License

[GNU AGPL-3.0-only](LICENSE) permits commercial use and carries source obligations when conveying the program or offering a modified version over a network. Your independently authored content remains yours. [Third-party notices](THIRD_PARTY_NOTICES.md) · [Artwork and examples](docs/assets.md)
