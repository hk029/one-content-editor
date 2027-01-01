# OneContent Editor 协作约定

先阅读 [README](README.md) 和 [项目结构](docs/architecture.md)，按任务选择修改范围。需要操作浏览器中的文稿时使用仓库内的 [工作台 Skill](skills/one-content-editor-skill/SKILL.md)。

- 在包含 `package.json` 的仓库根目录执行命令。默认开发地址是 `127.0.0.1:4176`，预览地址是 `127.0.0.1:42868`。测试优先使用示例文稿和独立的浏览器环境。
- 使用 [本机文件与命令](skills/one-content-editor-skill/references/files.md) 中的 CLI 放入文稿、生成主题或做局部改动。先核对工作目录与版本。普通导入保留副本，关联文件会写回原稿。
- 保护现有文稿和用户改动。切换模式不应改写正文或触发另存。样式、封面和多图布局需遵循各自的数据范围。
- 内置主题只读。首次修改产生个人模板，之后对同一 ID 自动保存。复制时生成新 ID。组件选择同步到对应类型的默认样式。
- 共用核心放在 `src/`。可选主题通过 `src/extensions/` 接入。不要将外部插件、真实账户、个人素材或配置嵌入社区构建。
- 修改后执行相关测试和 `npm run verify`。新增公开文件更新 `scripts/source-files.txt`，更换依赖运行 `npm run notices`，公开打包前执行 `npm run package:source`。
- UI 改动需要检查真实页面，说明哪些外部平台效果没有验证。用户只要求本地修改时，交付本地文件或预览即可。
