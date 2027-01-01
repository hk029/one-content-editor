---
title: Markdown 排版测试
subtitle: 常用写法与渲染效果对照
author: 格式速查
layout_preset: paper
---

# 一级标题 · 海边考察手册

> [!TIP]
> 单击段落就能改字。按 `⌘ /` 或 `Ctrl /` 查看整篇源码。想重新试一遍，从文稿菜单再打开一份「Markdown 排版测试」。

## 二级标题 · 行内标记

### 三级标题 · 常用写法

| 写法 | 排版效果 |
| :--- | :--- |
| `**加粗**` 或 `__加粗__` | **加粗** 或 __加粗__ |
| `*斜体*` 或 `_斜体_` | *斜体* 或 _斜体_ |
| `***粗斜体***` | ***粗斜体*** |
| `~~删去~~`、`++补入++` | ~~删去~~、++补入++ |
| `==高亮==` | ==高亮== |
| `H~2~O`、`m^2^` | H~2~O、m^2^ |
| `` `map.png` `` | `map.png` |

能在正文里单独选中的 **粗体**、==高亮== 和 `行内代码`，都可以在「文章样式 → 组件」中换样式。

行末加两个半角空格，或像这样加一个反斜线。\
这里是同一段里的手动换行。

[行内链接](https://commonmark.org/ "CommonMark") · [引用式链接][spec] · <https://commonmark.org/> · 脚注[^tide]

反斜线可以转义 \*星号\* 和 \# 井号。HTML 是缩写，表格里的竖线写成 `\|`。

#### 四级标题

##### 五级标题

###### 六级标题

---

## 引用与列表

> [!NOTE]
> 图中只有路线示意。水位和潮时请查当地公告。

> 走到转角，海面忽然就出现了。
>
> > 防波堤上有一排钓鱼的人。

- 随身物品
  - 笔记本
  - 铅笔
- 一只纸杯

1. 查好退潮时间。
2. 在面包店集合。
3. 沿着防波堤走到灯塔。

- [x] 记下时间
- [ ] 给照片加图注

潮间带
: 海岸上介于高潮线和低潮线之间的地带。

## 插图与表格

在表格分隔行中使用 `:---`、`:---:` 和 `---:`，分别表示左对齐、居中和右对齐。

![沿海步行路线示意图](map.png "面包店、石阶和灯塔")

| 地点 | 记录 | 分钟 |
| :--- | :---: | ---: |
| 面包店 | 麻雀 | 7 |
| 石阶 | 小鱼 | 10 |
| 灯塔 | 速写 | 18 |

## 代码高亮

围栏内的 Markdown 是代码示例，里面的图片语法不会当成真实配图。

```markdown
## 海边的下午

**黄色的风筝** 飞到海面上。
> 风从堤岸那边吹来。

![这只是代码](demo.png)
```

```diff
- const minutes = 12
+ const minutes = 47
```

```typescript
type Stop = { name: string; minutes: number }
const stops: Stop[] = [
  { name: '面包店', minutes: 7 },
  { name: '石阶', minutes: 10 },
  { name: '灯塔', minutes: 18 },
]
const total = stops.reduce((sum, stop) => sum + stop.minutes, 12)
```

```python
def distance(steps: int, stride: float = 0.65) -> float:
    return steps * stride
```

```json
{ "start": "bakery", "end": "lighthouse", "minutes": 47 }
```

也可以用波浪号围住代码。

~~~css
blockquote {
  color: var(--article-quote);
  padding: 0.8em 1em;
}
~~~

下面是缩进四个空格的纯文本。

    原图    map.png
    起点    面包店
    终点    灯塔

## 公式

步行平均速度 $v = s/t$。停留时间可以这样算。

$$
47 - 12 = 7 + 10 + 18 = 35
$$

[spec]: https://spec.commonmark.org/

*[HTML]: HyperText Markup Language

[^tide]: 地点和时长都是排版示例，实际出行请查当地潮汐表。
