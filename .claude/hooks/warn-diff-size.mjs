#!/usr/bin/env node
// 差分が大きくなったことを、Claude と利用者に知らせる Claude Code の hook
// 書き込みは止めない。続けるか分けるかは、CONTRIBUTING.md の「作業の大きさ」に従って人間が決める
// ファイルの変更後に動き、STEP 行を超えるたびに 1 回だけ知らせる

import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// CONTRIBUTING.md の行数と揃える
const STEP = 300

const BASES = ['main', 'origin/main']

const input = JSON.parse(readFileSync(0, 'utf8'))

const git = (cwd, ...args) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  })

const findBase = (root) => {
  for (const name of BASES) {
    try {
      return git(root, 'merge-base', name, 'HEAD').trim()
    } catch {
      // このブランチがなければ、次の候補を試す
    }
  }
  return 'HEAD'
}

// 追加と削除の合計。バイナリは git が数えないので 0 になる
const countTracked = (root, base, ...options) => {
  const stat = git(root, 'diff', '--shortstat', ...options, base)
  return [...stat.matchAll(/(\d+) (?:insertion|deletion)/g)].reduce((sum, [, n]) => sum + Number(n), 0)
}

// まだ git add していない新しいファイルの行数
const countUntracked = (root) => {
  const paths = git(root, 'ls-files', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean)
  let sum = 0
  for (const path of paths) {
    try {
      const text = readFileSync(join(root, path), 'utf8')
      if (text && !text.includes('\0')) sum += text.replace(/\n$/, '').split('\n').length
    } catch {
      // 読めないファイルは数えない
    }
  }
  return sum
}

const main = () => {
  const root = git(input.cwd, 'rev-parse', '--show-toplevel').trim()
  const branch = git(root, 'branch', '--show-current').trim() || 'HEAD'
  const base = findBase(root)

  const untracked = countUntracked(root)
  const total = countTracked(root, base) + untracked
  const level = Math.max(0, Math.ceil(total / STEP) - 1)

  // 同じ段階で何度も知らせないように、知らせた段階をブランチごとに .git の中へ残す
  const statePath = resolve(root, git(root, 'rev-parse', '--git-path', 'claude-diff-size.json').trim())
  let state = {}
  try {
    state = JSON.parse(readFileSync(statePath, 'utf8'))
  } catch {
    // 初めて動いたとき
  }
  const last = state[branch] ?? 0
  if (level === last) return
  writeFileSync(statePath, JSON.stringify({ ...state, [branch]: level }))
  if (level < last) return

  const withoutSpace = countTracked(root, base, '-w', '--ignore-blank-lines') + untracked
  const size = `差分が ${total} 行になった（空白と空行だけの違いを除くと ${withoutSpace} 行）`

  console.log(
    JSON.stringify({
      systemMessage: `${size}。続けるか分けるかを確かめてください`,
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: [
          `${size}。これは警告であり、書き込みは禁止されていない。`,
          'ビルドが通るなど、きりのよいところまで進めたら手を止め、CONTRIBUTING.md の「作業の大きさ」に従って変更の内訳を利用者に伝え、続けるか分けるかの判断を待つこと。',
          'この作業について利用者がすでに続けると決めているなら、そのまま続けてよい。',
        ].join('\n'),
      },
    }),
  )
}

try {
  main()
} catch {
  // 数えられないときは何も知らせず、作業を妨げない
}
