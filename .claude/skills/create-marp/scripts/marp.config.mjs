// class に landscape / portrait を付けたページだけ、用紙の向きを変える
const PAGES = {
  landscape: { width: 1123, height: 794 },
  portrait: { width: 794, height: 1123 },
}

const css = Object.entries(PAGES)
  .map(
    ([name, { width, height }]) => `
@page ${name} { size: ${width}px ${height}px; margin: 0; }
svg[data-page='${name}'] > foreignObject > section { transform: none !important; }
@media print {
  svg[data-marpit-svg][data-page='${name}'] {
    page: ${name};
    width: ${width}px !important;
    height: ${height}px !important;
  }
}`,
  )
  .join('\n')

// bare テンプレートの HTML を画面で読むとき、ページを紙のように区切って並べる
// bare は各ページを画面いっぱいに広げ、背景も白いので、そのままだと境目が見えない
const SIZES = [
  { width: 1123, height: 794 },
  { width: 794, height: 1123 },
  { width: 1280, height: 720 },
]

const screenCss = `
@media screen {
  html:has(> body > svg[data-marpit-svg]),
  html > body:has(> svg[data-marpit-svg]) {
    height: auto;
    background: #d9dee3;
    scroll-snap-type: none;
  }
  html > body:has(> svg[data-marpit-svg]) {
    padding: 32px 16px;
  }
  html > body > svg[data-marpit-svg] {
    width: 100%;
    height: auto;
    margin: 0 auto 32px;
    background: #fff;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
  }
${SIZES.map(
  ({ width, height }) =>
    `  html > body > svg[data-marpit-svg][viewBox='0 0 ${width} ${height}'] { max-width: ${width}px; }`,
).join('\n')}
}`

const pageOrientation = (md) => {
  const { marpit } = md

  // 各ページを包む SVG の寸法を、クラスで指定した向きに差し替える
  md.core.ruler.push('page_orientation', (state) => {
    if (state.inlineMode) return

    let svg
    let frames = []

    for (const token of state.tokens) {
      if (token.type === 'marpit_inline_svg_open') {
        svg = token
        frames = []
      } else if (token.type === 'marpit_inline_svg_content_open') {
        frames.push(token)
      } else if (token.type === 'marpit_inline_svg_close') {
        svg = undefined
      } else if (token.type === 'marpit_slide_open' && svg) {
        const classes = (token.attrGet('class') ?? '').split(/\s+/)
        const name = Object.keys(PAGES).find((key) => classes.includes(key))
        const [, , deckWidth, deckHeight] = svg.attrGet('viewBox').split(' ').map(Number)
        if (!name || (name === 'landscape') === deckWidth > deckHeight) continue

        const { width, height } = PAGES[name]
        svg.attrSet('viewBox', `0 0 ${width} ${height}`)
        svg.attrSet('data-page', name)
        for (const frame of frames) {
          frame.attrSet('width', String(width))
          frame.attrSet('height', String(height))
        }
      }
    }
  })

  const { render } = marpit
  marpit.render = (...args) => {
    const result = render.apply(marpit, args)
    return { ...result, css: `${result.css}\n${css}\n${screenCss}` }
  }
}

export default {
  themeSet: ['../assets/business.css', '../assets/developer.css'],
  allowLocalFiles: true, // PDF に手元の図を埋め込むため。信頼できる原稿だけを変換する
  engine: ({ marp }) => marp.use(pageOrientation),
}
