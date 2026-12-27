#!/usr/bin/env node
/**
 * Cài hook chặn đẩy nhầm: `node scripts/git-hooks/cai-dat.mjs`. Chạy một lần sau khi clone và
 * mỗi khi sửa luật. Chép vào thư mục .git CHUNG nên mọi worktree dùng một bản.
 */
import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const day = path.dirname(fileURLToPath(import.meta.url))
const git = (...a) =>
  spawnSync('git', ['-C', day, ...a], { encoding: 'utf8' }).stdout.trim()
const hooksPath = git('config', '--get', 'core.hooksPath')
if (hooksPath) {
  console.error(
    `core.hooksPath đang trỏ tới ${hooksPath} nên git sẽ bỏ qua hook này. Chưa cài.`,
  )
  process.exit(1)
}
const goc = path.join(
  git('rev-parse', '--path-format=absolute', '--git-common-dir'),
  'hooks',
)
const dich = path.join(goc, 'pre-push')
if (existsSync(dich) && !readFileSync(dich, 'utf8').includes('hg-day')) {
  console.error(`${dich} đã có hook khác. Chưa cài, để khỏi ghi đè.`)
  process.exit(1)
}
mkdirSync(path.join(goc, 'hg-day'), { recursive: true })
for (const f of ['pre-push.mjs', 'quy-tac-day.mjs'])
  copyFileSync(path.join(day, f), path.join(goc, 'hg-day', f))
writeFileSync(dich, '#!/bin/sh\nexec node "$(dirname "$0")/hg-day/pre-push.mjs" "$@"\n')
chmodSync(dich, 0o755)
console.log(`Đã cài hook chặn đẩy nhầm vào ${goc}`)
