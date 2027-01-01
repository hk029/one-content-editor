---
title: Markdown 排版测试
subtitle: 从行内标记到多行代码
author: 编辑示例
layout_preset: paper
---

# 沿海观察记录

这份文稿可以随意编辑。切到 **源码** 查看写法，切回写作区检查样式。文稿菜单里可以再打开一份。

## 标题与行内格式

### 今天的潮汐

这是普通段落，含有 **加粗文字**、*斜体*、***粗斜体***、~~删除线~~、==高亮==、++插入++ 和 `inline code`。海水里有 H~2~O，面积单位可以写 m^2^。

行末加两个半角空格，或像这样加一个反斜线。\
这里是同一段里的手动换行。

[示例链接](https://example.org/) 和脚注[^tide]。反斜线可以转义 \*星号\*。

#### 四级标题

##### 五级标题

###### 六级标题

---

## 引用与列表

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

## 公式

步行平均速度 $v = s/t$。停留时间可以这样算。

$$
47 - 12 = 7 + 10 + 18 = 35
$$

[^tide]: 地点和时长都是排版示例，实际出行请查当地潮汐表。
