# 本机文件与命令

命令均从工作台项目根目录运行。只安装了 Skill 时，从 Skill 根目录把 `npm run ai --` 换为 `node scripts/one-content-editor.mjs`。程序只依赖 Node.js。需要机器可解析的 JSON 时可用 `npm run -s ai --` 隐藏 npm 日志。

## 首次启动

只有 Skill 时，从本文件上一级目录执行 `node scripts/setup.mjs`。想使用已有项目，可传 `--dir "项目根目录"`。指定文稿目录用 `--workspace "文章目录"`。两个目录用途不同，避免在文章目录里安装依赖。启动选项见 `node scripts/setup.mjs --help`。服务已经可用时可直接用下面的文件命令。

## 先确认目录

```sh
npm run ai -- info
npm run ai -- list
npm run ai -- list "文章"
npm run ai -- --help
```

`info` 返回工作目录和目录标识。`list` 列出一层子目录与可编辑的文件。按需进入指定目录，避免递归采集无关文稿。使用正斜线相对路径。`WORKBENCH_PORT` 指定端口，默认 4176。客户端只连接本机回环地址。

需要可丢弃示例时运行 `npm run ai -- demo`，它会新建一个独立子目录，包含 `湖心亭校样.md` 和 `雪夜.css`。每次创建返回文件相对路径、版本与 `open` 链接。先关联文章，再关联样式。链接只是定位，不会自动授权写回。

## 把内容放进去

```sh
npm run ai -- create "文章/周末散步.md" --from "原稿.md"
npm run ai -- read "文章/周末散步.md" --json
```

`--from` 读取执行目录下的本机文件，目标是工作目录下的新文件。也可从标准输入读入 UTF-8 文本。大段原稿优先用文件，避免 shell 改写反引号、变量或换行。`create` 只写文本。带本地图片时保留相对目录，或直接在原稿所在的工作目录中选择文件。只需导入浏览器副本时，不要新建磁盘文件。

## 修改正文或 CSS

```sh
npm run ai -- patch "文章/周末散步.md" "路过一家店" "路过一家花店" --version "<刚读到的版本>"
npm run ai -- write "文章/周末散步.md" --version "<刚读到的版本>" --from "修订稿.md"
```

把占位符替换为 `read --json` 返回的实际 `version`。单个修改用 `patch`，要求原片段恰好出现一次。多处改动先在临时副本中完成，检查差异再用 `write`。并发变化会拒绝旧版本写入。不能为了通过检查直接取新版本号重试旧稿。

## 创建或局部微调主题

```sh
npm run ai -- theme "主题/海边来信.css" --primary "#146648" --paper "#fffaf2" --strong "#994425"
npm run ai -- read "主题/海边来信.css" --json
npm run ai -- color "主题/海边来信.css" quote "#584335" --version "<当前版本>"
npm run ai -- patch "主题/海边来信.css" "padding: 8px 16px;" "padding: 6px 12px;"
```

指定 `primary`、`heading`、`text`、`strong`、`quote`、`highlight`、`paper` 中所需的角色即可。`theme` 接受对应的 `--参数`，色值使用六位十六进制。`color` 更新唯一的变量声明，保留其他规则和注释。如果只想调整某个组件，修改相应声明，避免重新生成整份样式。

- 外部手写 CSS 首次「关联样式」会生成独立个人模板，文件改动会同步到预览。界面里的改动留在浏览器。如果用户希望双向同步，用「另存主题」创建新文件，并确认新关联。
- 内置主题只读。界面第一次改动会生成个人模板。已有个人模板默认写回本模板。另存文稿不等于复制模板。
- 工作台导出的 CSS 头部含模板信息。保留首行和分隔注释，优先改可见规则或变量。`#write`、`.markdown-body` 和支持的文章元素可用。写法见[主题与组件](themes.md)。

## 验收与冲突

读取文件，对照目标段落、YAML 和非目标样式。打开同一浏览器中的目标文稿，等待「已保存」和「已关联」。前台自动检查约每 1.2 秒一次。若有冲突，先保留两份或解除关联再另存。目录切换、文件移动、CSS 无法解析和原文件有新版本时，都应先查清原因。

调用失败会返回非零退出码。`info` 失败时核对本机服务、端口和 `WORKBENCH_FILES`。不得通过将开发服务暴露到公网来打通远程 Agent。
