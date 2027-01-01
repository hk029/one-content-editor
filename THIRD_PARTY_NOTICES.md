# 第三方依赖与许可

根据 `package-lock.json` 中的生产依赖生成，按包名和版本合并。同一包的不同版本分别列出。构建和测试专用工具请查阅锁文件。

分发构建产物时随附 [依赖许可原文](licenses/third-party.txt)。各依赖保留原作者的版权和许可。KaTeX 的数学字体由对应的 npm 包提供。

| 包名 | 版本 | 用途 | 许可证 |
| --- | --- | --- | --- |
| `@codemirror/autocomplete` | 6.20.4 | 传递依赖 | MIT |
| `@codemirror/commands` | 6.11.2 | 直接依赖 | MIT |
| `@codemirror/lang-css` | 6.3.1 | 传递依赖 | MIT |
| `@codemirror/lang-html` | 6.4.12 | 传递依赖 | MIT |
| `@codemirror/lang-javascript` | 6.2.5 | 传递依赖 | MIT |
| `@codemirror/lang-markdown` | 6.5.3 | 直接依赖 | MIT |
| `@codemirror/language` | 6.13.1 | 直接依赖 | MIT |
| `@codemirror/lint` | 6.9.8 | 传递依赖 | MIT |
| `@codemirror/search` | 6.7.3 | 直接依赖 | MIT |
| `@codemirror/state` | 6.7.6 | 直接依赖 | MIT |
| `@codemirror/streamparser` | 6.0.0 | 传递依赖 | MIT |
| `@codemirror/view` | 6.44.5 | 直接依赖 | MIT |
| `@lezer/common` | 1.5.7 | 传递依赖 | MIT |
| `@lezer/css` | 1.3.9 | 传递依赖 | MIT |
| `@lezer/highlight` | 1.2.5 | 传递依赖 | MIT |
| `@lezer/html` | 1.3.14 | 传递依赖 | MIT |
| `@lezer/javascript` | 1.5.8 | 传递依赖 | MIT |
| `@lezer/lr` | 1.4.14 | 传递依赖 | MIT |
| `@lezer/markdown` | 1.8.3 | 直接依赖 | MIT |
| `@marijn/find-cluster-break` | 1.0.4 | 传递依赖 | MIT |
| `@types/trusted-types` | 2.0.7 | 传递依赖 | MIT |
| `argparse` | 2.0.1 | 传递依赖 | Python-2.0 |
| `commander` | 15.0.0 | 传递依赖 | MIT |
| `crelt` | 1.0.7 | 传递依赖 | MIT |
| `dompurify` | 3.4.17 | 直接依赖 | (MPL-2.0 OR Apache-2.0) |
| `entities` | 4.5.0 | 传递依赖 | BSD-2-Clause |
| `fflate` | 0.8.4 | 直接依赖 | MIT |
| `highlight.js` | 11.12.0 | 直接依赖 | BSD-3-Clause |
| `html-to-image` | 1.11.13 | 直接依赖 | MIT |
| `js-tokens` | 4.0.0 | 传递依赖 | MIT |
| `katex` | 0.19.0 | 直接依赖 | MIT |
| `linkify-it` | 5.0.2 | 传递依赖 | MIT |
| `loose-envify` | 1.4.0 | 传递依赖 | MIT |
| `lucide-react` | 0.468.0 | 直接依赖 | ISC |
| `markdown-it-abbr` | 2.0.0 | 直接依赖 | MIT |
| `markdown-it-deflist` | 4.0.0 | 直接依赖 | MIT |
| `markdown-it-footnote` | 4.0.0 | 直接依赖 | MIT |
| `markdown-it-ins` | 4.0.0 | 直接依赖 | MIT |
| `markdown-it-mark` | 4.0.0 | 直接依赖 | MIT |
| `markdown-it-sub` | 2.0.0 | 直接依赖 | MIT |
| `markdown-it-sup` | 2.0.0 | 直接依赖 | MIT |
| `markdown-it-task-lists` | 2.1.1 | 直接依赖 | ISC |
| `markdown-it-texmath` | 1.0.0 | 直接依赖 | MIT |
| `markdown-it` | 14.3.3 | 直接依赖 | MIT |
| `mdurl` | 2.1.0 | 传递依赖 | MIT |
| `punycode.js` | 2.3.1 | 传递依赖 | MIT |
| `react-dom` | 18.3.1 | 直接依赖 | MIT |
| `react` | 18.3.1 | 直接依赖 | MIT |
| `scheduler` | 0.23.2 | 传递依赖 | MIT |
| `style-mod` | 4.1.5 | 传递依赖 | MIT |
| `uc.micro` | 2.1.0 | 传递依赖 | MIT |
| `w3c-keyname` | 2.2.8 | 传递依赖 | MIT |
| `yaml` | 2.9.1 | 直接依赖 | ISC |

运行 `npm run notices` 重新收集，运行 `npm run check:package` 检查一致性。
