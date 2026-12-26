#!/usr/bin/env node
// 原稿を実際に描画し、紙面からのはみ出しと、行数の多すぎる表のセルを報告する
// 使い方: node check-overflow.mjs 原稿.md [原稿.md ...]
// 終了コード: 0 = 問題なし、1 = 問題あり、2 = 検査できなかった

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// 表のセルに許す行数
const MAX_CELL_LINES = 1

// 1 ページにつき、セルの行数の問題を何件まで表示するか
const MAX_CELL_REPORTS = 5

const here = dirname(fileURLToPath(import.meta.url))
const isWindows = process.platform === 'win32'

const findBrowser = () => {
  const { CHROME_PATH, PROGRAMFILES, LOCALAPPDATA } = process.env
  const programs = [PROGRAMFILES, process.env['PROGRAMFILES(X86)'], LOCALAPPDATA].filter(Boolean)
  const candidates = [
    CHROME_PATH,
    ...programs.map((dir) => join(dir, 'Google/Chrome/Application/chrome.exe')),
    ...programs.map((dir) => join(dir, 'Microsoft/Edge/Application/msedge.exe')),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ]
  const found = candidates.find((path) => path && existsSync(path))
  if (!found) {
    throw new Error('Chrome か Edge が見つかりません。環境変数 CHROME_PATH に実行ファイルの場所を指定してください')
  }
  return found
}

const run = (command, args, options = {}) =>
  execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 180_000,
    ...options,
  })

const renderHtml = (source, output) => {
  const args = [
    '--yes',
    '@marp-team/marp-cli',
    source,
    '--config',
    join(here, 'marp.config.mjs'),
    '--template',
    'bare',
    '--no-stdin',
    '-o',
    output,
  ]
  // Windows の npx はシェル経由でしか起動できない
  if (isWindows) run('npx', args.map((arg) => `"${arg}"`), { shell: true })
  else run('npx', args)
}

// ブラウザの中で動く部分。外側の変数は参照できない
const measure = (maxCellLines) => {
  const TOLERANCE = 1

  const pages = [...document.querySelectorAll('svg[data-marpit-svg]')].map((svg, index) => {
    const section = [...svg.querySelectorAll('section')].find(
      (el) => !['background', 'pseudo'].includes(el.dataset.marpitAdvancedBackground),
    )
    const frame = section.getBoundingClientRect()
    const scale = frame.width / section.offsetWidth
    const style = getComputedStyle(section)
    const area = {
      left: parseFloat(style.paddingLeft),
      top: parseFloat(style.paddingTop),
      right: section.offsetWidth - parseFloat(style.paddingRight),
      bottom: section.offsetHeight - parseFloat(style.paddingBottom),
    }
    const toPage = (rect) => ({
      left: (rect.left - frame.left) / scale,
      top: (rect.top - frame.top) / scale,
      right: (rect.right - frame.left) / scale,
      bottom: (rect.bottom - frame.top) / scale,
    })
    const visible = (rect) => rect.width > 0 && rect.height > 0
    const shorten = (text) => {
      const line = text.replace(/\s+/g, ' ').trim()
      return line.length > 24 ? `${line.slice(0, 24)}…` : line
    }

    // 文字の矩形を上から順に見て、重ならなくなったところを次の行と数える
    const countLines = (cell) => {
      const range = document.createRange()
      range.selectNodeContents(cell)
      const rects = [...range.getClientRects()].filter(visible).sort((a, b) => a.top - b.top)
      let lines = 0
      let middle = -Infinity
      for (const rect of rects) {
        if (rect.top < middle) continue
        lines += 1
        middle = rect.top + rect.height / 2
      }
      return lines
    }

    const over = { top: 0, right: 0, bottom: 0, left: 0 }
    const first = {}
    const note = (side, amount, label) => {
      if (amount <= TOLERANCE) return
      if (label) first[side] ??= label
      over[side] = Math.max(over[side], amount)
    }
    const compareX = (rect, label) => {
      const box = toPage(rect)
      note('left', area.left - box.left, label)
      note('right', box.right - area.right, label)
    }
    const compareY = (rect, label) => {
      const box = toPage(rect)
      note('top', area.top - box.top, label)
      note('bottom', box.bottom - area.bottom, label)
    }

    const issues = []
    const body = [...section.children].filter((el) => !['HEADER', 'FOOTER'].includes(el.tagName))

    for (const root of body) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode
        if (!node.data.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        const rects = [...range.getClientRects()].filter(visible)
        // 文字の枠は行より上下に大きいので、文字は横方向だけを見る
        for (const rect of rects) compareX(rect, shorten(node.data))

        // 紙面には収まっていても、セルや工程の枠から出ている文字
        const box = node.parentElement.closest('td, th, section.flow ol > li')
        if (box) {
          const edge = box.getBoundingClientRect().right
          const amount = Math.max(0, ...rects.map((rect) => (rect.right - edge) / scale))
          if (amount > TOLERANCE) issues.push({ kind: 'box', amount, label: shorten(node.data) })
        }
      }

      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (getComputedStyle(el).display === 'inline') continue
        // 表やリスト全体の先頭ではなく、実際に出ている行を報告する
        const label = el.matches('p, li, th, td, pre, blockquote, h1, h2, h3, h4, h5, h6')
          ? shorten(el.textContent)
          : el.getAttribute('alt')
        for (const rect of [...el.getClientRects()].filter(visible)) {
          compareX(rect, label)
          compareY(rect, label)
        }
      }

      for (const cell of root.querySelectorAll('td, th')) {
        const lines = countLines(cell)
        if (lines > maxCellLines) issues.push({ kind: 'lines', lines, label: shorten(cell.textContent) })
      }

      const images = root.matches('img') ? [root] : [...root.querySelectorAll('img')]
      for (const img of images) {
        if (!img.naturalWidth) issues.push({ kind: 'image', label: img.getAttribute('src') })
      }
    }

    for (const side of ['bottom', 'right', 'top', 'left']) {
      if (over[side]) issues.push({ kind: side, amount: over[side], label: first[side] ?? '図や枠' })
    }

    return {
      page: index + 1,
      title: shorten(section.querySelector('h1, h2, h3')?.textContent ?? '見出しなし'),
      split: section.classList.contains('split'),
      issues,
    }
  })

  const result = document.createElement('pre')
  result.id = 'overflow-result'
  result.textContent = encodeURIComponent(JSON.stringify(pages))
  document.body.append(result)
}

const describe = ({ kind, amount, lines, label }, split) => {
  const px = `${Math.ceil(amount)}px`
  if (kind === 'image') return `画像を読み込めない: ${label}`
  if (kind === 'lines') return `セルが ${lines} 行になっている: 「${label}」`
  if (kind === 'box') return `枠から右に ${px} はみ出し: 「${label}」`
  if (kind === 'right' && split) return `左右の列に入りきらない: 「${label}」から`
  const side = { top: '上', right: '右', bottom: '下', left: '左' }[kind]
  return `${side}に ${px} はみ出し: 「${label}」${kind === 'bottom' ? 'から' : ''}`
}

const inspect = (source, browser, work) => {
  const html = join(work, 'slides.html')
  renderHtml(source, html)

  // 画像の相対パスを、原稿のある場所から解決させる
  const base = `<base href="${pathToFileURL(dirname(source)).href}/">`
  const script = `<script>addEventListener('load', async () => { await document.fonts.ready; (${measure})(${MAX_CELL_LINES}) })</script>`
  const page = readFileSync(html, 'utf8')
    .replace(/<head[^>]*>/i, (tag) => tag + base)
    .replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `${script}</body>`)
  writeFileSync(html, page)

  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    `--user-data-dir=${join(work, 'profile')}`,
    '--window-size=1400,1400',
    '--virtual-time-budget=15000',
    '--dump-dom',
    pathToFileURL(html).href,
  ]
  if (process.env.CHROME_NO_SANDBOX) args.unshift('--no-sandbox')

  const found = run(browser, args).match(/<pre id="overflow-result">([^<]*)<\/pre>/)
  if (!found) throw new Error('ブラウザから測定結果を受け取れませんでした')
  return JSON.parse(decodeURIComponent(found[1]))
}

const sources = process.argv.slice(2)
if (sources.length === 0) {
  console.error('使い方: node check-overflow.mjs 原稿.md [原稿.md ...]')
  process.exit(2)
}

let status = 0
for (const name of sources) {
  const work = mkdtempSync(join(tmpdir(), 'marp-overflow-'))
  try {
    const source = resolve(name)
    if (!existsSync(source)) throw new Error('ファイルがありません')

    const pages = inspect(source, findBrowser(), work)
    if (pages.length === 0) throw new Error('ページが見つかりません')

    const bad = pages.filter(({ issues }) => issues.length > 0)
    console.log(`${basename(name)}: ${pages.length} ページ中 ${bad.length} ページに問題`)
    for (const { page, title, split, issues } of bad) {
      console.log(`  ${page} ページ「${title}」`)
      const cells = issues.filter(({ kind }) => kind === 'lines')
      const others = issues.filter(({ kind }) => kind !== 'lines')
      for (const issue of [...others, ...cells.slice(0, MAX_CELL_REPORTS)]) {
        console.log(`    ${describe(issue, split)}`)
      }
      if (cells.length > MAX_CELL_REPORTS) {
        console.log(`    ほかに ${cells.length - MAX_CELL_REPORTS} 個のセルが ${MAX_CELL_LINES + 1} 行以上`)
      }
    }
    if (bad.length > 0) status = Math.max(status, 1)
  } catch (error) {
    console.error(`${basename(name)}: 検査できませんでした。${error.stderr || error.message}`)
    status = 2
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}
process.exitCode = status
