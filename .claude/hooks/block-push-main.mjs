#!/usr/bin/env node
// main ブランチへの git push を止める Claude Code の hook
// GitHub のルールセットは管理者を対象外にしていて、利用者の認証で動く AI も対象外になるので、ここで止める
// 理由は CONTRIBUTING.md の「GitHub の設定」に書いてある

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const PROTECTED = 'main'

const input = JSON.parse(readFileSync(0, 'utf8'))
const command = String(input.tool_input?.command ?? '')

// 値を次の引数にとる git のグローバルオプション
const GLOBAL_WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--exec-path'])
// 値を次の引数にとる git push のオプション
const PUSH_WITH_VALUE = new Set(['-o', '--push-option', '--repo', '--receive-pack', '--exec'])
// ブランチをまとめて送るオプション
const PUSH_ALL = new Set(['--all', '--mirror', '--branches'])

const currentBranch = (cwd) => {
  try {
    return execFileSync('git', ['branch', '--show-current'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return ''
  }
}

const normalize = (ref) => ref.replace(/^refs\/heads\//, '')

// 1 つの git push が main に届くなら、その理由を返す
const check = (tokens, cwd) => {
  let i = 1
  let dir = cwd
  while (i < tokens.length && tokens[i].startsWith('-')) {
    const [name, value] = tokens[i].split(/=(.*)/s)
    if (GLOBAL_WITH_VALUE.has(name) && value === undefined) {
      if (name === '-C') dir = resolve(dir, tokens[i + 1] ?? '.')
      i += 2
    } else {
      i += 1
    }
  }
  if (tokens[i] !== 'push') return null

  const positional = []
  for (i += 1; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (!token.startsWith('-') || token === '-') {
      positional.push(token)
      continue
    }
    if (PUSH_ALL.has(token)) return `${token} はすべてのブランチを送るので、${PROTECTED} も含まれる`
    if (PUSH_WITH_VALUE.has(token)) i += 1
  }

  const branch = currentBranch(dir)
  const refspecs = positional.slice(1)
  if (refspecs.length === 0) {
    return branch === PROTECTED ? `今のブランチが ${PROTECTED} なので、${PROTECTED} に送られる` : null
  }
  for (const refspec of refspecs) {
    const spec = refspec.replace(/^\+/, '')
    const source = spec.includes(':') ? spec.slice(0, spec.lastIndexOf(':')) : spec
    let target = spec.includes(':') ? spec.slice(spec.lastIndexOf(':') + 1) : spec
    if (target === 'HEAD' || (!spec.includes(':') && source === 'HEAD')) target = branch
    if (normalize(target) === PROTECTED) return `${refspec} は ${PROTECTED} に送る指定になっている`
  }
  return null
}

const main = () => {
  // コマンドの区切りごとに分け、それぞれの git push を調べる
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const tokens = segment.trim().split(/\s+/).map((t) => t.replace(/^['"]|['"]$/g, ''))
    const start = tokens.indexOf('git')
    if (start === -1) continue
    const reason = check(tokens.slice(start), input.cwd)
    if (!reason) continue
    console.log(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'deny',
          permissionDecisionReason: [
            `${PROTECTED} への git push は禁止されている（${reason}）。`,
            `作業ブランチに push して PR を作ること。${PROTECTED} への変更は CONTRIBUTING.md の「ブランチ」に従う。`,
            'どうしても必要なら、利用者が自分で push する。',
          ].join('\n'),
        },
      }),
    )
    return
  }
}

try {
  main()
} catch {
  // 調べられないときは止めない
}
