![OneContent Editor · Markdown 写作、公众号排版、小红书多图](docs/images/banner.svg)

# OneContent Editor

**一份内容，多种呈现。** 在本机写一篇 Markdown，选好主题和封面，一键复制到公众号。切到小红书多图模式，就能边改正文边看分页，整组图片一次导出。

**也可以让 AI 帮你排版。** 用自带的 [Agent Skill](skills/one-content-editor-skill/SKILL.md) 把文章放进编辑器、生成一套主题，或只调深引用的颜色。关联本地 Markdown 和 CSS 后，你和 AI 改动的内容都会在编辑器里实时显示。

[上手指南](docs/guide.md) · [和 AI 一起写](docs/ai.md) · [制作主题](docs/plugins.md) · [项目结构](docs/architecture.md) · [GitHub](https://github.com/hk029/one-content-editor) · [English](README.en.md)

![OneContent Editor 实拍。左侧是带灯塔插图的示例稿，右侧可直接修改七种颜色和正文样式](docs/images/editor.jpg)

## 在本机打开

安装 Node.js 22.12 或更高版本。如果你已经[下载源码 ZIP](https://github.com/hk029/one-content-editor/archive/refs/heads/main.zip)，解压后进入包含 `package.json` 的目录，从 `npm ci` 开始即可。

```sh
git clone https://github.com/hk029/one-content-editor.git
cd one-content-editor
npm ci
npm run local
```

浏览器自动打开 [127.0.0.1:4176](http://127.0.0.1:4176/)。第一次进去就能试排带插图的[《我给散步画了一张地图》](public/examples/welcome.md)。想直接用现有文章目录，把最后一行换成 `npm run local -- "你的文章目录"`。新用户默认使用 `~/Documents/OneContent Editor`，首次写文件时创建。如果只有旧版工作目录，编辑器会继续使用它。

## 和 AI 一起写

在 **文稿菜单 → AI 与本地文件** 下载 Skill，或直接把 [one-content-editor-skill](skills/one-content-editor-skill/SKILL.md) 交给支持 Skill 的 Agent。可以直接告诉它想要的结果。

| 你可以这样说 | 工作台里的结果 |
| --- | --- |
| 「把这篇 Markdown 放进工作台，保留图片和原文，给我一个能打开的链接。」 | AI 在工作目录创建新稿，返回定位链接。点 **打开并关联** 就能接着写。 |
| 「做一套叫『海边来信』的主题。米白纸张、松绿小标题，重点用陶土红，引用留白小一点。」 | AI 生成独立 CSS。点 **关联样式**，用自己的全文看效果。 |
| 「只把引用文字调深，别动标题、正文和其他配色。」 | AI 只改引用色变量。当前文章自动更新，其他样式保持原样。 |

**可以先试一次联动。** 保持工作台运行，在同一项目目录开第二个终端，运行 `npm run ai -- demo`。它会生成一篇短文和一套主题。依次打开返回的两个 `open` 链接，关联文稿和样式。之后在文字编辑器里改一句话、在 CSS 里换一个色值，就能看到变化。

![本地文件管理器实拍。Markdown 双向同步，已有 CSS 跟随文件更新](docs/images/files.jpg)

- 想试排副本，用 **文稿菜单 → 打开 Markdown**。想和 Obsidian、Typora 或 AI 共用同一篇文章，用 **本地文件 → 打开并关联**。
- 想在工作台里调样式、同时把改动写进 CSS，用 **本地文件 → 另存主题**。对已有手写 CSS，默认只读取更改，保留原文件的格式和注释。
- 工作台本身无需模型密钥。所用 AI 由你选择，发给它的内容遵循该工具的数据设置。

[安装 Skill、生成主题、局部修改和冲突处理](docs/ai.md) · [Agent 命令手册](skills/one-content-editor-skill/references/files.md)

## 试排第一篇文章

1. 点右上角 **文章样式 → 对比 6 套**。每张卡片都用当前文章的摘录。选一张看全文，再改一个色块。
2. 从 **内置主题** 开始改，会自动得到一个个人模板。给它起个名字。想保留这一版时先点 **复制**，再继续调。
3. 点 **复制到公众号**，粘贴到公众号编辑器。封面单独导出。或切到 **小红书多图**，查看每一页，点 **导出全部图片** 下载 ZIP。

想看语法支持范围，打开 **文稿菜单 → Markdown 排版测试**。这篇[测试稿](public/examples/markdown.md)涵盖行内标记、嵌套列表、Markdown 和 diff 代码、图片、公式、脚注与表格。

## 写作时，只保留一份正文

| 你要做的事 | 在哪里操作 |
| --- | --- |
| 写文章 | 像在文档里一样直接编辑。点进一段文字修改 Markdown，切出后看排版。支持大纲、查找替换和源码视图。 |
| 管理文稿 | 新建文档后获得独立 ID。文档列表可以按标题和 ID 搜索。再次打开默认恢复上次编辑的文稿。 |
| 关联文件 | 顶栏的文件夹按钮可浏览本地目录。保存后自动同步，双方都改过时暂停并保留选择权。 |
| 调整配图 | 拖入或粘贴图片，点图替换、写图注、删除。拖角点等比缩放，拖边框分别调宽高。 |
| 做公众号封面 | 在正文顶部选择封面模板，替换模板插图或恢复默认。已有整张成图时，直接换图并按 2.35∶1 等比例裁剪。 |
| 排公众号正文 | 预览和复制共用一套样式规则，复制时生成内联样式。目标平台仍可能调整字体、间距和图片。 |
| 做多图 | 切换模式后右侧展开分页预览。可用青屿、暖纸、深海三款配色，按 3∶4、4∶5、1∶1 或自定尺寸导出 PNG。 |

![小红书多图实拍。正文、分页效果和导出参数在同一个窗口里](docs/images/cards.jpg)

## 同一段文字，六种排法

![六套主题用同一段文字对比标题、正文与引用，每套显示七个可复制的色值](docs/images/compare.jpg)

| 类别 | 主题 | 从这里开始试 |
| --- | --- | --- |
| 书卷 | 阅读手记 · 墨色随笔 | 长文、随笔。看正文的字形、段距和引文留白。 |
| 极简 | 简白纪事 · 技术笔记 | 产品更新、技术教程。比较行内代码和多行代码。 |
| 杂志 | 绿金专栏 | 有章节的专题。用章号和细线表格组织内容。 |
| 明快 | 晴橘手账 | 旅行和日常记录。用橘色题签、暖色引文和图注。 |

**主题可以拆开改。** 在「组件」里点选正文中的标题、引用、强调、高亮、行内代码、表格或图片。更换组件会调整模板中该类型的默认样式。内置主题保留原样，个人模板自动保存。其他文稿保留各自的排版快照。

**习惯用 CSS 也可以。** 导入、编辑或导出正文 CSS，使用七个颜色变量。[从一份可导入的 CSS 开始](docs/examples/coastal.css)，或按[主题开发指南](docs/plugins.md)添加一个可复用的插件。

## 文稿存在哪里

草稿和本地配图默认保存在当前浏览器的 IndexedDB。最近文稿 ID 和个人模板保存在本机浏览器。换浏览器、换端口或清除站点数据都会影响访问。**重要文章请下载「文稿和配图」，另外保存封面和 CSS。** 普通导入只编辑副本。关联的 Markdown 会写回磁盘，文档 ID、封面和多图设置仍由当前浏览器保存。

未关联文件时，新图片默认仅保存在草稿里。关联文稿后，新增的相对路径配图也会写入文稿目录。需要时可选择本机目录、PicGo、七牛云 Kodo、兰空图床或自定义上传服务。文稿中的网络图片会访问对应地址。启用自动上传前请确认接收方和凭证。[了解备份与图片设置](docs/guide.md) · [安全说明](SECURITY.md)

## 面向开发者

```text
src/
  app/          应用入口、工作区与全局设置
  documents/    文档列表、本机草稿、冲突保护
  workspace/    本地文件管理器、文稿与主题同步
  editor/       CodeMirror 编辑与 Markdown 即时渲染
  markdown/     语法、代码高亮、分页
  themes/       排版规则、颜色、CSS 与个人模板
  extensions/   插件接口、注册入口、晴橘手账示例
  media/        配图、尺寸与可选图床
  wechat/       公众号富文本与剪贴板
  cover/        封面画布与裁剪
  cards/        多图预览、PNG 与 ZIP
server/         文件代理、本机图片服务、内置文档页
public/         公开示例与自带插图
tests/          编辑、存储、导出与插件回归
skills/         可单独安装的 Agent Skill、无依赖命令行工具
```

| 命令 | 用途 |
| --- | --- |
| `npm run local` | 启动编辑器与本机文件代理，自动打开浏览器 |
| `npm run dev` | 启动相同的开发服务，手动打开浏览器 |
| `npm run ai -- --help` | 查看读取、放入文稿、生成主题和局部修改命令 |
| `npm test` | 运行自动化测试 |
| `npm run check` | TypeScript 类型检查 |
| `npm run build` | 检查并构建到 `dist/` |
| `npm run preview` | 在 [42868 端口](http://127.0.0.1:42868/) 预览上一次构建 |
| `npm run verify` | 测试、构建、依赖许可和发布清单校验 |
| `npm run package:source` | 生成并回读源码 ZIP、Skill ZIP 和 SHA-256 校验文件 |
| `npm run build:share` | 完整校验并构建带对应源码下载入口的静态版本 |

[参与贡献](CONTRIBUTING.md) · [工程设计](docs/architecture.md) · [打包与发布前检查](docs/release.md) · [更新记录](CHANGELOG.md)

## 许可与素材

本项目采用 [GNU AGPL v3.0 only](LICENSE)。允许商业使用，分发程序或通过网络向用户提供修改版时有相应的源码和许可义务。完整条款以许可证原文为准。正常使用编辑器创作的独立文章和图片归各自权利人所有。

[第三方依赖](THIRD_PARTY_NOTICES.md) · [示例和插图说明](docs/assets.md) · [安全问题报告](SECURITY.md)
