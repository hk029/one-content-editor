# 项目结构与数据流

[首页](../README.md) · [主题开发](plugins.md) · [贡献指南](../CONTRIBUTING.md)

OneContent Editor 是一款本机优先的 React 应用。Vite 提供开发、构建和预览。浏览器负责正文编辑、主题计算、图片裁剪和导出。启动时可指定一个工作目录。独立的文件代理提供目录浏览、版本检查、文稿与 CSS 读写和相对路径配图。相册和 PicGo 使用各自的图片接口。

## 一篇文稿如何显示

```text
Markdown + 正文配图 + 当前文章的版式快照
    ├─ CodeMirror 6 → 即时编辑和源码视图
    ├─ Markdown 渲染 → 文章样式与组件 → 内联 HTML → 剪贴板
    ├─ 文稿属性 + 封面设置 + 图片 → Canvas → 封面 PNG
    └─ 正文块 + 多图设置 → 等尺寸测量 → 分页预览 → PNG / ZIP
```

正文和可复用主题独立保存。选择写作或多图只改变当前视图。更改图片尺寸等需要回到 Markdown 的信息通过明确的编辑器事务写入。封面图片和个人模板名称无需写进文章。

| 想修改的能力 | 先读这些文件 |
| --- | --- |
| 应用装配与打开方式 | `src/main.tsx`、`src/app/App.tsx`、`src/documents/Notebook.tsx` |
| 文稿 ID、版本与持久化 | `src/documents/documents.ts`、`tests/storage.test.ts` |
| 本机文件代理与联动 | `server/workspace.mjs`、`server/localPaths.mjs`、`server/loopback.mjs`、`src/workspace/`、`tests/workspaceService.test.js`、`tests/workspaceSync.test.tsx` |
| Agent 与启动命令 | `skills/one-content-editor-skill/scripts/setup.mjs`、`skills/one-content-editor-skill/scripts/one-content-editor.mjs`、`scripts/local.mjs`、[命令说明](../skills/one-content-editor-skill/references/files.md) |
| 行内格式、快捷键、组件定位 | `src/editor/Writer.tsx`、`commands.ts`、`inline.ts`、`blocks.ts`、`live.ts` |
| 解析、语法高亮和分页 | `src/markdown/markdown.ts`、`code.ts`、`frontmatter.ts` |
| 文章主题、颜色与 CSS | `src/themes/typography.ts`、`palette.ts`、`articleCss.ts`、`articleCssFile.ts` |
| 模板保存与复制 | `src/themes/useArticleTheme.ts`、`CurrentTheme.tsx`、`TemplateEditor.tsx` |
| 插件入口与注册校验 | `src/extensions/api.ts`、`enabled.ts`、`registry.ts` |
| 图片、文件导入与文稿 ZIP | `src/media/media.ts`、`pictureSizing.ts`、`imageStorage.ts`、`server/imageService.mjs` |
| 公众号富文本 | `src/wechat/wechat.ts`、`WechatCopyButton.tsx` |
| 封面 | `src/cover/ArticleCover.tsx`、`coverDesign.ts`、`coverCanvas.ts`、`crop.ts` |
| 多图 | `src/cards/useCardPreview.tsx`、`CardPage.tsx`、`capture.ts` |
| 内置指南 | `server/guide.mjs` 读取经过列举的 Markdown 文件，构建与开发使用同一套内容。 |

## 关联文稿如何同步

`npm run local` 使用 Vite Node API 启动回环服务并打开浏览器。开发和预览中间件在同一来源挂载 `/__studio/files/`。`WORKBENCH_DIR` 决定唯一工作目录，`WORKBENCH_FILES=off` 关闭服务。纯静态构建不会携带 Node 端的文件读写能力。

| POST 操作 | 请求和返回 |
| --- | --- |
| `info` | 返回本机工作目录和目录标识，后续操作需携带该标识。 |
| `list` | 按相对路径返回当前层级的目录、Markdown 和 CSS。 |
| `read` | 返回内容和磁盘字节的 SHA-256 版本。传入同版本号时只返回未变化标志。 |
| `write` | `version: null` 只创建新文件。更新时必须提交上次读取的版本，冲突返回 409。保留文件原有的 UTF-8 BOM 和 CRLF 约定。 |
| `image` / `put-image` | 读取相对路径的栅格图片，或校验类型后新建配图。相同内容可以重复提交，不覆盖不同内容。 |

`src/workspace/useFileSync.ts` 在前台约每 1.2 秒检查一次。草稿同时保存目录标识、相对路径、磁盘版本和同步基准。浏览器草稿先通过已有的 IndexedDB 版本检查，文件服务再核对磁盘版本。外部修改通过 CodeMirror 事务应用，保留光标和撤销历史。输入法组字或上传过程中延后同步。旧请求完成时再次检查当前绑定和本地内容。

只改磁盘时采用新内容，只改编辑区时按关联方式决定是否写回。双方内容相同时只更新基准，两边都变时暂停并提供副本。写入在同一服务内串行，临时文件留在目标目录，替换前再校验文件。它无法为其他编辑器提供跨进程锁，重要资料仍要备份。

CSS 以规范化的主题导出文本作为比较基准。读入已有样式默认只跟随磁盘，另存完整 CSS 后才打开双向写入。封面和模板名称不进入 CSS。主题 ID 变化时暂停原关联。

## 边界与回归

**草稿。** 每篇文稿具有随机 ID。IndexedDB 的 `drafts`、`recent` 和 `media` 分开存内容、列表摘要和二进制。保存前比对版本，冲突时中止写入。一次预览、滚动或浏览样式不应产生新草稿或修改正文。旧资料结构发生变化时，先补充读取旧稿的测试。

**样式。** `articleRules` 生成文章样式，写作区和公众号复制分别消费这些规则。颜色变量在写作区保持引用，导出富文本时展开。个人模板保留 `local-` ID。修改已有个人模板时仅回写本次变动字段，减少旧快照覆盖其他更改的风险。

**图片。** 正文显示用临时对象 URL，导出时按需取实际内容。图片路径要和正文中的引用一致。处理外部链接、同名文件和 ZIP 中的相对路径时，分别验证导入、预览与再次导出。

**分页。** 分页前等待字体与配图尺寸，固定自然宽高比。测量和导出共用 `CardCanvas`，包括页脚。长代码、表格和普通长段落有拆分规则。仍然放不下的内容会在生成原图时提示调整。不要用隐藏溢出掩盖缺字。

**扩展。** 优先把主题、颜色和组件组合放入主题插件。新增编辑能力时先定义适用范围、用户触发方式、撤销语义、数据权限和测试。当前没有内置模型调用，文稿不会因编辑自动发给 AI。
