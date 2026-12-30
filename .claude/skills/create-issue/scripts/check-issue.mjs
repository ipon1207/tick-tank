#!/usr/bin/env node
// Issue の下書きが、テンプレートの形に沿っているかを調べる
// 使い方: node check-issue.mjs <種類> "<タイトル>" <本文のファイル>
// 終了コード: 0 = 問題なし、1 = 問題あり、2 = 検査できなかった

import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// 完了条件に許す個数
const MAX_CONDITIONS = 5

// 1 画面に収めるための、空行を除いた行数の上限
const MAX_LINES = 40

const REQUIRED = '完了条件'

const templates = join(dirname(fileURLToPath(import.meta.url)), '../../../../.github/ISSUE_TEMPLATE')

const readLines = (path) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)

// コードブロックの中を空行に置き換え、行番号を保ったまま対象から外す
const withoutCode = (lines) => {
  let inCode = false
  return lines.map((line) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode
      return ''
    }
    return inCode ? '' : line
  })
}

const headingsOf = (lines) => lines.filter((line) => line.startsWith('## ')).map((line) => line.slice(3).trim())

const readTemplate = (type) => {
  const types = readdirSync(templates)
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.slice(0, -3))
  if (!types.includes(type)) throw new Error(`種類は ${types.join('、')} のどれかにする: ${type}`)

  const lines = readLines(join(templates, `${type}.md`))
  const title = lines.find((line) => line.startsWith('title:')) ?? ''
  return {
    prefix: title.slice('title:'.length).trim().replace(/^(['"])(.*)\1$/, '$2').trim(),
    headings: headingsOf(lines),
  }
}

const check = (type, title, path) => {
  const problems = []
  const { prefix, headings } = readTemplate(type)
  const raw = readLines(path)
  const lines = withoutCode(raw)

  // タイトル
  const rest = title.startsWith(`${prefix} `) ? title.slice(prefix.length + 1) : undefined
  if (prefix && !rest?.trim()) problems.push(`タイトルが「${prefix} 〜」の形になっていない: ${title}`)
  if (/[〈〉]/.test(title)) problems.push('タイトルに〈〉の空欄が残っている')

  // 書きかけ
  if (raw[0] === '---') problems.push('1 行目: front matter が残っている')
  let comment = false
  lines.forEach((line, i) => {
    if (comment || line.includes('<!--')) problems.push(`${i + 1} 行目: コメントが残っている`)
    if (line.includes('<!--')) comment = !line.slice(line.lastIndexOf('<!--')).includes('-->')
    else if (comment && line.includes('-->')) comment = false
    if (/[〈〉]/.test(line)) problems.push(`${i + 1} 行目: 〈〉の空欄が残っている`)
  })

  // 見出し
  const used = headingsOf(lines)
  const unknown = used.filter((heading) => !headings.includes(heading))
  for (const heading of unknown) problems.push(`テンプレートにない見出しがある: ${heading}`)
  const known = used.filter((heading) => headings.includes(heading))
  const expected = headings.filter((heading) => known.includes(heading))
  if (known.join('\n') !== expected.join('\n')) problems.push('見出しが重複しているか、順番がテンプレートと違う')
  if (!used.includes(REQUIRED)) problems.push(`「${REQUIRED}」がない`)

  // 見出しごとの中身
  let current
  const bodies = new Map()
  raw.forEach((line, i) => {
    if (lines[i].startsWith('## ')) {
      current = line.slice(3).trim()
      bodies.set(current, [])
    } else if (current && line.trim()) bodies.get(current).push(line)
  })
  for (const [heading, body] of bodies) {
    if (body.length === 0) problems.push(`「${heading}」が空になっている。書くことがなければ見出しごと消す`)
  }
  if (bodies.has(REQUIRED)) {
    const count = bodies.get(REQUIRED).filter((line) => /^\s*- \[[ xX]\] \S/.test(line)).length
    if (count === 0) problems.push(`「${REQUIRED}」に「- [ ] 」の項目がない`)
    if (count > MAX_CONDITIONS) problems.push(`完了条件が ${count} 個ある。${MAX_CONDITIONS} 個までにして Issue を分ける`)
  }

  const size = raw.filter((line) => line.trim()).length
  if (size > MAX_LINES) problems.push(`空行を除いて ${size} 行ある。${MAX_LINES} 行までにする`)

  return problems
}

const [type, title, path, ...extra] = process.argv.slice(2)
if (!type || !title || !path || extra.length > 0) {
  console.error('使い方: node check-issue.mjs <種類> "<タイトル>" <本文のファイル>')
  process.exit(2)
}

try {
  const problems = check(type, title, path)
  if (problems.length === 0) console.log('問題なし')
  else {
    console.log(`${problems.length} 件の問題`)
    for (const problem of problems) console.log(`  ${problem}`)
  }
  process.exitCode = problems.length === 0 ? 0 : 1
} catch (error) {
  console.error(`検査できない (${error.message})`)
  process.exitCode = 2
}
