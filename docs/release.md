# 构建、打包与发布前检查

[项目首页](../README.md) · [许可证原文](../LICENSE) · [安全说明](../SECURITY.md)

这些命令均在项目根目录执行。它们只生成本地文件，不会创建远程仓库、提交代码、发送文稿或发布网站。

## 开发与验收

```sh
npm ci
npm audit
npm run verify
npm run package:source
```

`npm audit` 检查完整依赖树，包括为本机工作台提供服务的 Vite。可另用 `npm audit --omit=dev` 单独查看随页面运行的依赖。

`npm run verify` 依次运行测试、类型检查、生产构建、第三方许可清单核对和打包检查。`npm run package:source` 将清单中的文件打入 ZIP 并在内存中解压，逐项比对内容。

测试环境的 `jsdom` 暂时固定使用 `cssstyle@5.3.5`。5.3.6 和 5.3.7 在解析含 `background` 和后续声明的行内样式时会丢失属性。解除这个限制前，复查引用对齐、行内代码底色和自定义 CSS 三组测试。

| 产物 | 内容 |
| --- | --- |
| `dist/` | 默认社区版静态页面、示例、插图、内置文档、Skill 下载包和依赖许可。 |
| `artifacts/one-content-editor-<version>.zip` | 独立源代码目录，含锁文件、测试、文档、示例与 Skill。 |
| `artifacts/one-content-editor-skill-<version>.zip` | 独立 Agent Skill、初始化脚本、Node 命令行客户端和许可证。首次使用可获取并构建工作台。 |
| `artifacts/SHA256SUMS` | 以上两个 ZIP 的校验值。 |
| `dist-extended/` | 仅在指定额外插件入口构建时生成。 |

校验压缩包时，在 `artifacts` 目录执行 `shasum -a 256 -c SHA256SUMS`（macOS）或 `sha256sum -c SHA256SUMS`（Linux）。PowerShell 可以用 `Get-FileHash -Algorithm SHA256 *.zip` 将结果与 `SHA256SUMS` 逐个比较。

## 怎样维护源码包

1. 每次改动依赖，用项目锁文件重新安装。运行 `npm run notices`，审阅 [依赖清单](../THIRD_PARTY_NOTICES.md) 和 [许可原文](../licenses/third-party.txt) 的差异。未能确认许可的新增依赖须先核实。
2. 新增或移动文件时，在 `scripts/source-files.txt` 中按路径排序逐项登记，用正斜线分隔。不要把本机配置或文稿目录加入清单。完整 Git 仓库的公开范围还要另外检查，清单只约束发布脚本。
3. 运行 `npm run check:package`，检查操作文档的相对链接、示例与截图、Skill 元数据、文件名、依赖来源和常见敏感信息格式。自动检查只能辅助人工审阅。
4. 解压源码到新目录，运行 `npm ci`、`npm run verify` 和 `npm run local`。另起终端执行 `npm run ai -- demo`，在空白工作目录测试文稿与主题关联、刷新恢复、单项修改和冲突处理。使用全新的浏览器资料或测试端口打开一次，检查示例、模板复制、配图、封面、公众号复制和多图分页。
5. 检查待提交文件、Git 历史、文档截图、构建产物、分发权利和版本说明。只从干净的社区目录准备首次公开记录。

## 网络服务与许可

本机使用推荐 `npm run local`。开发服务器和 `npm run preview` 都是本地工具，附带仅限本机的文件代理、相册与 PicGo 接口。不要把它们直接暴露到公网。

需要一个带对应源码下载的静态社区构建时，清除 `WORKBENCH_PLUGINS` 后执行 `npm run build:share`。产物在 `dist/`。站点应部署在独立域名的根路径，保留 `/guide/`、许可证和 `/guide/source.zip`，从工作台「文稿菜单 → 使用指南与许可」可以找到下载入口。核对下载内容确实对应使用中的版本。只部署静态文件时没有本机文件代理、相册与 PicGo 中转服务。

AGPL 允许收费和商业使用。分发副本时须保留相关许可和版权信息，并按分发方式履行对应源码等义务。修改程序后让用户通过网络与它交互时，请特别阅读许可证第 13 条，确保这些用户获得获取对应源码的明确机会。

项目以外的组件、服务和素材有各自的权利边界。单独放置扩展、在构建时选择入口，均不自动获得闭源分发的许可。另行提供其他许可前，需核实全部相关代码、历史贡献与素材的授权。具体发布安排以许可证原文及适用法律为准。
