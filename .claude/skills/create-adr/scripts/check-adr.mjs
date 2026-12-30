#!/usr/bin/env node
// ADR の原稿に、テンプレートの書きかけが残っていないかを調べる
// 使い方: node check-adr.mjs docs/adr/001-xxx.md [docs/adr/002-xxx.md ...]
// 終了コード: 0 = 問題なし、1 = 問題あり、2 = 検査できなかった

import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

// ADR に許すページ数
const MAX_PAGES = 2

const STATUSES = ['Proposed', 'Accepted', 'Rejected', 'Deprecated', 'Superseded']

const check = (path) => {
  const problems = []
  const lines = readFileSync(path, 'utf8').replace(/^﻿/, '').split(/\r?\n/)

  // 先頭の front matter を切り出す
  if (lines[0] !== '---') {
    problems.push('1 行目: front matter で始まっていない')
    return problems
  }
  const end = lines.indexOf('---', 1)
  if (end === -1) {
    problems.push('front matter が閉じていない')
    return problems
  }
  const front = lines.slice(1, end)
  const value = (key) => {
    const line = front.find((l) => l.startsWith(`${key}:`))
    return line?.slice(key.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
  }

  const status = value('status')
  if (!status) problems.push('status がない')
  else if (!STATUSES.includes(status)) problems.push(`status が選択肢にない: ${status}`)

  // 本文を調べる。コードブロックの中は対象にしない
  let inCode = false
  let pages = 1
  let title
  let comment = false
  lines.forEach((line, i) => {
    const no = i + 1
    if (i <= end) {
      if (i > 0 && /^\s*#/.test(line)) problems.push(`${no} 行目: front matter のコメントが残っている`)
      if (/[〈〉]/.test(line)) problems.push(`${no} 行目: 〈〉の空欄が残っている`)
      if (/ADR-NNN/.test(line)) problems.push(`${no} 行目: ADR-NNN が残っている`)
      return
    }
    if (/^\s*(```|~~~)/.test(line)) {
      inCode = !inCode
      return
    }
    if (inCode) return

    if (line === '---') pages += 1
    if (!title && line.startsWith('# ')) title = line.slice(2).trim()

    if (comment || line.includes('<!--')) problems.push(`${no} 行目: コメントが残っている`)
    if (line.includes('<!--')) comment = !line.slice(line.lastIndexOf('<!--')).includes('-->')
    else if (comment && line.includes('-->')) comment = false

    if (/[〈〉]/.test(line)) problems.push(`${no} 行目: 〈〉の空欄が残っている`)
    if (/ADR-NNN/.test(line)) problems.push(`${no} 行目: ADR-NNN が残っている`)
    if (/hogehoge/.test(line)) problems.push(`${no} 行目: 例の URL が残っている`)
  })

  if (pages > MAX_PAGES) problems.push(`${pages} ページある。${MAX_PAGES} ページまでにする`)

  // ファイル名、見出し、header の番号と題名を揃える
  const number = basename(path).match(/^(\d{3})-[a-z0-9-]+\.md$/)?.[1]
  if (!number) problems.push('ファイル名が「001-use-room.md」の形になっていない')
  if (!title) problems.push('# の見出しがない')
  else {
    const titleNumber = title.match(/^ADR-(\d{3}) /)?.[1]
    if (!titleNumber) problems.push(`見出しが「ADR-001 決めたこと」の形になっていない: ${title}`)
    else if (number && titleNumber !== number) {
      problems.push(`ファイル名の番号 ${number} と見出しの番号 ${titleNumber} が違う`)
    }
    if (value('header') !== title) problems.push('header が見出しと同じになっていない')
  }

  return problems
}

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('使い方: node check-adr.mjs 原稿.md [原稿.md ...]')
  process.exit(2)
}

let failed = false
for (const file of files) {
  let problems
  try {
    problems = check(file)
  } catch (error) {
    console.error(`${file}: 読み込めない (${error.message})`)
    process.exit(2)
  }
  if (problems.length === 0) {
    console.log(`${file}: 問題なし`)
    continue
  }
  failed = true
  console.log(`${file}: ${problems.length} 件の問題`)
  for (const problem of problems) console.log(`  ${problem}`)
}
process.exit(failed ? 1 : 0)
