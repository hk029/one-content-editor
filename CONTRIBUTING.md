# 参与贡献

欢迎为 [OneContent Editor](https://github.com/hk029/one-content-editor) 修正编辑问题、改进文档或增加轻量主题。描述问题时最好带上一段其他人可以直接粘贴的 Markdown。

## 从可复现的例子开始

1. 进入仓库根目录，用 Node.js 22.12 以上版本运行 `npm ci` 和 `npm run dev`。
2. 打开「文稿菜单 → Markdown 排版测试」，精简出仍能复现问题的内容。有真实文章或账号信息时改用自写示例。
3. 根据[项目结构](docs/architecture.md)找到对应模块。修改共享排版规则要检查写作区、主题对比和公众号富文本。新增预设优先阅读[主题开发指南](docs/plugins.md)。
4. 为行为变化补充回归用例。用 `npm test -- tests/markdown.test.ts` 跑单个测试文件，提交前执行 `npm run verify`。

## 提交前

- 限定一次改动的范围，保留用户的 Markdown、正文图片、草稿 ID 和可恢复的旧版格式。
- 界面变更请附可公开的操作步骤和截图。涉及 CSS 时说明目标平台可能过滤的部分。
- 新文件同步登记到 `scripts/source-files.txt`。改动依赖时更新锁文件，运行 `npm run notices` 并核对许可。
- 新增插图、字体或示例时在 [素材清单](docs/assets.md) 标明来源和授权。不要提交真实文稿、图床配置、私有插件或生成的构建目录。
- 发现安全问题请按 [安全说明](SECURITY.md) 私下报告。

## 贡献许可

请确保有权提交相关代码与素材，且贡献能按本项目 [AGPL-3.0-only](LICENSE) 分发。提交包含第三方作品时请一并保留必要的声明和许可证。

变更用户操作时请同步更新 [README](README.md) 和 [使用指南](docs/guide.md)。持续集成只做检查，不会自动发布。
