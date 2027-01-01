import { ChevronDown } from 'lucide-react'
import { layouts } from '@/editor/blocks'
import {
  codeStyles,
  emphasisStyles,
  quoteStyles,
  sectionStyles,
  typefaces,
  type ArticleDesign,
} from '@/themes/typography'

function Scale({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  apply,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix?: string
  apply: (n: number) => void
}) {
  return (
    <label className="art-scale">
      <span>
        {label}
        <output>
          {value}
          {suffix}
        </output>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => apply(Number(e.target.value))}
      />
    </label>
  )
}
function Choice<T extends string>({
  label,
  value,
  options,
  apply,
}: {
  label: string
  value: T
  options: Record<T, string>
  apply: (next: T) => void
}) {
  return (
    <label className="art-select">
      <span>{label}</span>
      <select aria-label={label} value={value} onChange={(e) => apply(e.target.value as T)}>
        {(Object.keys(options) as T[]).map((key) => (
          <option value={key} key={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </label>
  )
}
const faces = Object.fromEntries(Object.entries(typefaces).map(([key, v]) => [key, v.name])) as Record<
  ArticleDesign['face'],
  string
>

export function DesignFields({
  design: d,
  patch,
}: {
  design: ArticleDesign
  patch: (changes: Partial<ArticleDesign>) => void
}) {
  const section = (name: string, children: React.ReactNode, expanded = false) => (
    <details className="art-section" open={expanded || undefined}>
      <summary>
        {name}
        <ChevronDown size={15} />
      </summary>
      <div>{children}</div>
    </details>
  )
  return (
    <>
      {section(
        '正文',
        <>
          <Choice
            label="正文样式"
            value={d.paragraph}
            options={layouts.p}
            apply={(paragraph) => patch({ paragraph })}
          />
          <Choice label="正文字体" value={d.face} options={faces} apply={(face) => patch({ face })} />
          <Scale
            label="正文字号"
            value={d.fontSize}
            min={13}
            max={22}
            suffix=" px"
            apply={(fontSize) => patch({ fontSize })}
          />
          <Scale
            label="正文行高"
            value={d.lineHeight}
            min={1.4}
            max={2.4}
            step={0.05}
            apply={(lineHeight) => patch({ lineHeight })}
          />
          <Scale label="段间距" value={d.gap} min={4} max={32} suffix=" px" apply={(gap) => patch({ gap })} />
          <Scale
            label="字间距"
            value={d.tracking}
            min={0}
            max={0.12}
            step={0.01}
            suffix=" em"
            apply={(tracking) => patch({ tracking })}
          />
        </>,
        true
      )}
      {section(
        '标题与章节',
        <>
          <Choice
            label="一级标题"
            value={d.titleStyle}
            options={layouts.h1}
            apply={(titleStyle) => patch({ titleStyle })}
          />
          <Scale
            label="一级标题字号"
            value={d.titleSize}
            min={18}
            max={42}
            suffix=" px"
            apply={(titleSize) => patch({ titleSize })}
          />
          <Choice
            label="二级标题"
            value={d.section}
            options={sectionStyles}
            apply={(section) => patch({ section })}
          />
          <Scale
            label="二级标题字号"
            value={d.headingSize}
            min={17}
            max={30}
            suffix=" px"
            apply={(headingSize) => patch({ headingSize })}
          />
          <Choice
            label="三级标题"
            value={d.minorStyle}
            options={layouts.h3}
            apply={(minorStyle) => patch({ minorStyle })}
          />
          <Scale
            label="三级标题字号"
            value={d.minorSize}
            min={14}
            max={28}
            suffix=" px"
            apply={(minorSize) => patch({ minorSize })}
          />
        </>
      )}
      {section(
        '引用与强调',
        <>
          <Choice
            label="引用样式"
            value={d.quote}
            options={quoteStyles}
            apply={(quote) => patch({ quote })}
          />
          <Choice
            label="加粗样式"
            value={d.emphasis}
            options={emphasisStyles}
            apply={(emphasis) => patch({ emphasis })}
          />
          <Choice
            label="高亮样式"
            value={d.markStyle}
            options={layouts.mark}
            apply={(markStyle) => patch({ markStyle })}
          />
        </>
      )}
      {section(
        '代码、图片与表格',
        <>
          <Choice
            label="行内代码"
            value={d.inlineCodeStyle}
            options={layouts.inlineCode}
            apply={(inlineCodeStyle) => patch({ inlineCodeStyle })}
          />
          <Choice label="代码配色" value={d.code} options={codeStyles} apply={(code) => patch({ code })} />
          <Choice
            label="表格样式"
            value={d.tableStyle}
            options={layouts.table}
            apply={(tableStyle) => patch({ tableStyle })}
          />
          <Choice
            label="图片样式"
            value={d.frame}
            options={layouts.image}
            apply={(frame) => patch({ frame })}
          />
          <Scale
            label="图片圆角"
            value={d.radius}
            min={0}
            max={24}
            suffix=" px"
            apply={(radius) => patch({ radius })}
          />
        </>
      )}
    </>
  )
}
