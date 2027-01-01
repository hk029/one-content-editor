# 用 AI 安装 OneContent Editor、导入文稿和定制主题

[项目首页](../README.md) · [操作指南](guide.md) · [主题变量与插件](plugins.md) · [Skill 命令手册](../skills/one-content-editor-skill/references/files.md)

你可以只装一个 Skill，再让本机 Agent 获取编辑器、安装依赖、构建并打开示例。编辑器已经在运行时，Agent 可以直接接着用。只需要写作、排版和导出的话，无需安装 Skill 或提供模型密钥。

## 第一步，安装 Skill

需要 Git、[Node.js](https://nodejs.org/) 22.12 或更高版本，以及能在本机运行命令的 Agent。用 npm 自带的 `npx` 运行 [Skills CLI](https://github.com/vercel-labs/skills)，在提示中选择你的 Agent。

```sh
npx skills add hk029/one-content-editor --skill one-content-editor-skill -g
```

`-g` 表示安装到当前用户，换个项目也能调用。只想在当前项目里使用，换成 `-p`。只装给某个工具时，可在命令末尾加 `-a codex` 或 `-a claude-code`。装好后新开会话，让 Agent 重新发现 Skill。

**已经有源码** 可以在仓库根目录执行 `npx skills add . --skill one-content-editor-skill -g`，或者直接请 Agent 读取 [SKILL.md](../skills/one-content-editor-skill/SKILL.md)。

**更喜欢下载 ZIP** 可以打开「文稿菜单 → AI 与本地文件 → 下载 Agent Skill」，把解压出的 `one-content-editor-skill` 整个目录放进工具的技能目录。Codex 可用 `$CODEX_HOME/skills`，默认是 `~/.codex/skills`。请保留脚本与参考文档的层级，避免在同一个 Agent 中同时安装两份。

**经常维护源码** 时，Codex 用户也可以只做一次本机链接。在项目根目录运行以下命令，之后更新仓库就能同步 Skill。仅在尚未安装同名 Skill 时使用，已有安装请沿用原有方式。

```sh
mkdir -p "${CODEX_HOME:-$HOME/.codex}/skills"
ln -s "$PWD/skills/one-content-editor-skill" "${CODEX_HOME:-$HOME/.codex}/skills/one-content-editor-skill"
```

想保留社区的六套主题，再加上自己的一批预设，使用[独立插件目录](plugins.md)。同一个 Skill 会随 `npm run local` 使用你的本机入口，文章、个人模板和图床配置仍按浏览器保存。

## 第二步，把这句话发给 Agent

> 用 $one-content-editor-skill 在我电脑上初始化并打开 OneContent Editor。先找已有的工作台。第一次用就下载官方仓库、安装依赖、构建并启动。打开自带的《张岱在船上，怎么看见了自己？》，把编辑器地址和文稿目录告诉我，不改我自己的稿子。

想用已有文件夹，可以补一句「源码放在我的项目目录，文章只关联『周末专栏』文件夹」。源码目录存程序，文章目录放 Markdown 和图片，两者可以完全分开。

**安装 Skill 本身不会启动程序。** 收到初始化请求后，Agent 从 Skill 中运行 `node scripts/setup.mjs`。你会看到以下结果。

| 本机情况 | 初始化脚本怎么做 |
| --- | --- |
| 已有可用服务 | 返回本机地址与工作目录。目标目录不一致时提醒核对，避免写错同名文章。 |
| 有项目源码 | 复用已有项目，按需安装依赖和构建。保留已有代码，不自动切分支或拉取更新。 |
| 只有 Skill | 从 [官方仓库](https://github.com/hk029/one-content-editor) 获取 `main`，缺省放到 `~/one-content-editor`，运行 `npm ci`、`npm run build` 和 `npm run local`。 |
| 端口被其他应用使用，或目标目录有其他文件 | 停止并说明原因。可指定其他地址或空目录。 |

首次启动后访问 [127.0.0.1:4176](http://127.0.0.1:4176/)。看到已有草稿时，先确认「已保存」，再从「文稿菜单 → 打开示例文稿」新建示例副本。只改主题时，Agent 可以只读 CSS。工作台不会自行把稿子发给模型，主动交给 Agent 的内容遵循对应工具的隐私设置。

## 第三步，让 AI 改一处给你看

> 给示例稿做一套「海边来信」。米白纸张，松绿小标题，重点用陶土红。只新建 CSS，保留正文和原主题。把可打开的链接给我。

打开返回的样式链接，确认文章后点 **关联样式**。等第一版显示后，再发一句。

> 引用文字再深一点，改为 `#584335`。只修改引用颜色，列出改动的那一行。

此时可以在文章里看到引用变深，其余配色保留。你可以继续在 Obsidian 或 Typora 改稿，Agent 在旁边调整 CSS。两份文件各自保存，预览跟随变化。

## 直接使用命令或指定已有目录

以下选项供想自己运行脚本的人使用。第一组命令从已安装的 **Skill 根目录** 执行，按需选一条。把示例路径替换为实际位置。

```sh
node scripts/setup.mjs
node scripts/setup.mjs --dir "../one-content-editor" --workspace "../articles"
node scripts/setup.mjs --prepare-only --dir "../one-content-editor"
```

如果 GitHub 的 HTTPS 克隆连续超时，已配置 GitHub SSH 的机器可以加 `--ssh`。也可以手动解压[官方源码](https://github.com/hk029/one-content-editor/archive/refs/heads/main.zip)，用 `--dir` 传入包含 `package.json` 的文件夹。脚本会识别项目并保留非空的无关目录。

已经在 **编辑器源码根目录** 时，日常只需运行 `npm run local`。默认文章目录是 `~/Documents/OneContent Editor`，仅存在旧版默认目录时会继续使用原目录。要使用现成的目录，可选下面一种方式。

```sh
# macOS / Linux
npm run local -- "$HOME/Documents/周末专栏"
```

```powershell
# Windows PowerShell
npm run local -- "$HOME\Documents\周末专栏"
```

选其中一种启动方式。更换目录前，等「已保存」且文件按钮没有显示「等待写入」，在原终端按 Ctrl+C，再用新路径启动。重用同一浏览器、同一地址和端口可以找回原来的草稿。切换目录后，以前的关联会暂停，避免误写新目录里同名的文章。

| 设置 | 作用 |
| --- | --- |
| `WORKBENCH_DIR` | 指定工作目录，传给 `npm run local` 的路径优先。开发和构建预览也读取该变量。 |
| `WORKBENCH_OPEN=off` | 启动本机服务时跳过自动打开浏览器，适合 Agent 或后台终端。 |
| `WORKBENCH_PORT` | `npm run local` 和 Skill 命令的端口，默认 4176。换端口时，两个终端要设成相同值。 |
| `WORKBENCH_FILES=off` | 关闭文件代理。已有浏览器草稿仍可编辑。 |

## 用命令复现一篇文稿和一套主题

保持本机服务运行，另开一个终端进入源码根目录。只有 Skill 时，在 Skill 目录执行 `node scripts/one-content-editor.mjs demo`。

```sh
npm run ai -- demo
```

1. 先打开 `md.open` 里的本机链接，在「本地文件」中点 **打开并关联**。你会看到《雪夜的两个「更」》。
2. 在同一浏览器打开 `css.open`。确认当前文稿标题，点 **关联样式**。生成的「雪夜」主题会成为个人模板。
3. 在工作台中修改最后一句。等文件夹按钮显示「已关联」，打开磁盘上的 `湖心亭校样.md`，能读到这句话。
4. 在磁盘上的 `雪夜.css` 里把 `--article-primary` 改为 `#ae3626`，保存。回到正文，观察「读音校对」小标题。
5. 点 **本地文件 → 另存主题**，另存为 `雪夜第二版.css`。回到「文章样式」调整段间距，检查新文件。第一版仍在原处。

![管理当前文稿和主题的文件关联](images/files.jpg)

## 三个可以直接交给 AI 的任务

### 放进一份已经写好的 Markdown

> 把我给你的原稿放到「周末专栏」下，文件叫「海边散步.md」。保留开头的 YAML、图片路径和代码，不要润色。给我能打开它的链接。

如果原稿已经在工作目录，直接从 **本地文件** 打开。要复制一份文字稿，可在项目目录执行下面的示例。

```sh
npm run ai -- create "周末专栏/海边散步.md" --from "原稿.md"
```

`--from` 读取的是命令执行位置的源文件。目标路径以工作目录为起点。该命令只复制文本，图片请保持 Markdown 中的相对位置。带图的文章适合直接关联整个文章所在目录。只想在浏览器试排时，用「文稿菜单 → 打开文章文件夹」。

### 新建一套主题

> 用米白底、海松绿二级标题和陶土红强调色做个主题。引用不要大引号，给文字留一点内边距。先做独立 CSS 给我试，保留当前模板。

```sh
npm run ai -- theme "主题/海边来信.css" --paper "#fffaf2" --primary "#156b63" --strong "#a04428"
```

以 [coastal.css](examples/coastal.css) 为例，Agent 还可以自行写一份 CSS，调整图片、表格和引文。七个颜色角色和组件写法见[主题指南](plugins.md)。在「本地文件」中选择这个 CSS，编辑器会使用当前文稿预览。

### 只改指定的颜色或原句

需要调色用 `color`，要把文中唯一的「慢慢走」换成「沿着河走」用 `patch`。下面两条可分别执行。

```sh
npm run ai -- color "主题/海边来信.css" quote "#584335"
npm run ai -- patch "周末专栏/海边散步.md" "慢慢走" "沿着河走"
```

`color` 只改一个指定变量。`patch` 仅在旧片段恰好出现一次时执行。遇到两处「慢慢走」，把前后几个字一并提供给 Agent。整篇修订先读版本号，按[命令手册](../skills/one-content-editor-skill/references/files.md)提交，避免意外覆盖。

## 哪些操作会写磁盘

| 操作 | 外部修改 → 编辑器 | 编辑器修改 → 文件 |
| --- | --- | --- |
| 文稿菜单 → 打开 Markdown 或文章文件夹 | 打开时导入一次 | 浏览器保留副本 |
| 本地文件 → 打开并关联 / 另存文稿 | 自动读取 | 直接写回该 Markdown |
| 本地文件 → 关联样式 | 自动应用到独立个人模板 | 保留手写 CSS，界面调整只存个人模板 |
| 本地文件 → 另存主题 | 自动应用 | 以工作台完整 CSS 格式保存到新文件 |
| 文稿菜单 → 另存为新文稿 | 新稿解除文件关联 | 原文件保持原样，个人模板仍可能共用 |

「另存文稿」「另存主题」支持 `周末/散步.md` 这样的子路径，只能创建新文件。两个按钮分别管理当前文章和当前样式。先打开文章，再关联主题。文档列表按草稿 ID 恢复关联。`?file=` 链接只定位文件，`?doc=` 在本浏览器恢复对应草稿。

## 同步、冲突和备份

- **多久能看到**　前台正在打开的文章约每 1.2 秒检查一次，切回页面会再检查。输入法组字时会等输入结束。右上角「已保存」指浏览器草稿，左侧文件夹按钮显示文件状态。关闭前等「等待写入」消失。
- **两边都改了**　点带警告的文件夹，选择「保留两份」。工作台先把编辑区内容存为文档列表中的「同步前副本」，再载入磁盘版。要保留编辑器现状，可以先「解除关联」，再另存为不同文件。不会自动合并两篇文章。
- **原文件移走或本机服务中断**　草稿保留在浏览器。恢复原目录和服务，或解除关联再另存。大幅改稿前建议先备份，文件同步不提供历史版本库。
- **样式没生效**　切到其他主题时，原 CSS 的联动暂停。切回关联的个人模板即可继续。语法不完整、未知属性或无法映射的 CSS 会出现提示，继续显示上次有效的样式。可用「导入 CSS」检查兼容范围。
- **哪些图片会一起保存**　新增相对路径配图会写到文稿所在目录下，默认使用 `配图/`。同名文件内容不同时会停止写入。移除正文里的图片只移除引用。封面、图床设置、分页参数另存在浏览器。网络图片仍保留原链接。
- **支持范围**　UTF-8 的 `.md`、`.markdown`、`.css` 单文件不超过 2 MB，CSS 还需通过文章样式校验。相对配图支持 PNG、JPEG、GIF、WebP、AVIF、BMP，单张不超过 32 MB。首次自动读取最多 64 张、合计 96 MB。上级目录、隐藏文件和符号链接不在文件管理范围内。

文件代理仅供可信设备上的本机使用。静态托管时仍可导入副本、编辑和导出。完整边界见[安全说明](../SECURITY.md)。
