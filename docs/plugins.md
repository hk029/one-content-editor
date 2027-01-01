# 自定义文章样式和主题插件

想给自己的文章换一种排法，可以在工作台里完成。想让使用同一构建的每个人都能选到一个预设，再考虑插件。

## 在界面里做模板

打开「文章样式 → 整篇」。选一个预设后直接修改，或点「新建模板」从示例开始。前者自动创建个人模板，后者可以先预览而不应用。已经在个人模板上时，调整会自动保存。如需保留原来那套，先点「复制」。

在「组件」模式点选某一段，再选择组件。修改一级标题不会修改二级标题，修改行内代码也不会更换整块代码的配色。新的组件选择会成为对应类型的默认值。封面版式属于模板，封面文字与上传的图片属于当前文章。

## 让 AI 帮你改一处样式

本机服务运行时，可让 Agent 使用 [工作台 Skill](../skills/one-content-editor-skill/SKILL.md)。用 `npm run ai -- theme "主题/新专栏.css"` 生成主题，在「本地文件」里点「关联样式」。如果只想改变引用文字颜色，执行 `npm run ai -- color "主题/新专栏.css" quote "#57392e"`。

已有手写 CSS 随磁盘更新，界面只修改浏览器里的模板。需要把界面调整写回 CSS 时，从「本地文件 → 另存主题」创建新文件。保留原文件有助于日后继续手写。更多示例见[与 AI 一起写](ai.md)。

## 导入 CSS

先下载或打开 [coastal.css](examples/coastal.css)。在「文章样式 → 导入 CSS」选择该文件，核对预览和跳过的规则，再应用。点「编辑 CSS」可以查看当前样式。建议在导出文件上保留工作台的注释和元数据，方便再次导入。

| 含义 | 变量 |
| --- | --- |
| 主题色 | `--article-primary` |
| 标题色 | `--article-heading` |
| 正文色 | `--article-text` |
| 强调色 | `--article-strong` |
| 引文色 | `--article-quote` |
| 高亮色 | `--article-highlight` |
| 纸张色 | `--article-paper` |

```css
#write h2 {
  color: var(--article-primary);
  font-size: 22px;
}

#write blockquote {
  border-radius: 8px;
  padding: 12px 16px;
}
```

导入器识别 `#write`、`.markdown-body` 和文章元素的常用选择器。支持的属性及映射在 `src/themes/articleCss.ts`。粘贴整套网页样式时，无法映射的规则会跳过或提示。外部资源、脚本、页面级定位、`@import`、`@font-face` 和 `url()` 不适用于文章 CSS。导出 CSS 只携带正文样式。

## 给项目接入主题

社区版包含五套基础设计。第六套「晴橘手账」由 `src/extensions/sunrise.ts` 提供，这也是可运行的最小插件。`src/extensions/enabled.ts` 是默认插件列表。

可以直接试用[扩展示例](examples/extension.ts)。先在项目根目录完成 `npm ci`，关闭同一端口上自己启动的旧服务，或用以下独立端口测试。

**macOS / Linux**

```sh
WORKBENCH_PLUGINS=docs/examples/extension.ts npm run dev -- --port 4186
```

**PowerShell**

```powershell
$env:WORKBENCH_PLUGINS = "docs/examples/extension.ts"
npm run dev -- --port 4186
```

打开 [127.0.0.1:4186](http://127.0.0.1:4186/)。在「书卷」应能看到「海边来信」，对比窗口有 7 套。默认入口仍然是 6 套。回到普通构建时，在新终端运行 `npm run dev`，或先取消当前终端的变量。两种启动方式使用不同端口时，浏览器里的草稿也相互独立。

## 接口与约束

- 插件遵循 `src/extensions/api.ts` 的 `WorkbenchPlugin`。入口必须默认导出插件数组。导入 `@/extensions/enabled` 可以保留示例插件，省略它会仅保留基础设计与该入口提供的插件。
- 每个插件有唯一 `id` 和一个 `themes` 数组。每项需要 `group`、`note` 和 `design`。分类选 `books`、`clean`、`press` 或 `vivid`。
- 插件和主题 ID 均以小写英文字母开头，后续可用小写字母、数字和连字符，最长 64 个字符。主题 ID 避开基础设计和 `local-` 前缀。对已分发的主题保留原有 ID，降低旧文稿恢复时的歧义。
- `design` 至少提供 `id`、`name`。其余属性继承阅读手记。用六位十六进制颜色，枚举值见 `src/editor/blocks.ts`。类型检查可帮助发现拼写错误。
- 插件是可信构建代码，拥有与应用相同的权限。只在审阅后接入。这个接口当前负责提供主题，没有运行时插件市场或隔离沙箱。

## 同一套核心，多套发行配置

编辑器、文件服务和 [Agent Skill](../skills/one-content-editor-skill/SKILL.md) 放在同一个仓库。每次改编辑、复制、分页或导出逻辑时，只维护这一处。个人配色和临时排版可以存在浏览器模板库中，也可以导出 CSS。需要固定分发的一组主题适合放在独立插件目录，有版本管理需求再为它建一个私有仓库。

```text
projects/
  one-content-editor/           编辑器和 Skill，共享代码
  my-onecontent-themes/         本机额外的主题，不参与社区版打包
    index.ts                    入口可参考 docs/examples/extension.ts
```

从项目根目录运行下面的命令，入口文件沿用[示例插件](examples/extension.ts)的导出约定。

```sh
WORKBENCH_PLUGINS=../my-onecontent-themes/index.ts npm run local
```

保留 `...community` 可以在六套社区预设上追加你的主题。插件在启动时加载。已有工作台先确认保存状态，再用原地址重启。插件只添加主题选项，旧项目的草稿、个人模板和图床账户需单独迁移。

### 在这台电脑上默认加载

如果每次都想用同一个插件，在主仓根目录将 `.private/plugins.ts` 链接到自己审核过的入口。下面的命令适用于 macOS 和 Linux，已有同名文件时先检查它的去向。

```sh
mkdir -p .private
ln -s ../../my-onecontent-themes/index.ts .private/plugins.ts
npm run local
```

`npm run local` 优先使用显式的 `WORKBENCH_PLUGINS`，未设置时才读取这个本机入口。Skill 启动也遵循这个顺序。想临时只看社区主题，可以在另一端口运行 `WORKBENCH_PLUGINS='' WORKBENCH_PORT=4186 npm run local`。不同端口的浏览器草稿相互独立。

`.private/` 由 Git 和源码归档忽略。`npm run dev` 和 `npm run build` 不读取这个本机入口。

把 `WORKBENCH_PLUGINS` 指向同一个入口，再运行 `npm run build`。扩展版写入 `dist-extended/`，可用 `npm run preview -- --outDir dist-extended` 预览。

编辑器逻辑、导出规则和草稿修复集中在公共核心。额外入口只引用接口和组件，避免复制整个编辑器。构建路径隔离只解决工程组织问题。发布组合程序前仍需检查许可证、素材权利和对应源码义务。

仓库中的示例由 TypeScript 与测试一起检查。仓库外的 TypeScript 文件由外部项目自行做类型检查。`npm run verify` 和 `npm run build:share` 面向默认社区入口，运行前清除扩展变量。
