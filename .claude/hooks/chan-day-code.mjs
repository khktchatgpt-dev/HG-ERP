#!/usr/bin/env node
/**
 * PreToolUse (Bash | PowerShell): không cho Claude đẩy đè hay tắt hook pre-push, và bắt cài
 * hook đó trước lần đẩy đầu tiên. Soát nội dung do pre-push làm. Hook này hỏng thì lệnh vẫn
 * chạy (thoát 1 không chặn) — khoá mọi lệnh shell vì một lỗi vặt là hại hơn lợi.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { soatLenh } from '../../scripts/git-hooks/quy-tac-day.mjs'

const lenh = JSON.parse(readFileSync(0, 'utf8'))?.tool_input?.command
if (typeof lenh === 'string' && /push|hooks/i.test(lenh)) {
  const { day, loi } = soatLenh(lenh)
  if (day && !loi.length) {
    const day0 = path.dirname(fileURLToPath(import.meta.url))
    const goc = spawnSync(
      'git',
      ['-C', day0, 'rev-parse', '--path-format=absolute', '--git-common-dir'],
      { encoding: 'utf8' },
    ).stdout?.trim()
    const cai = goc && path.join(goc, 'hooks', 'pre-push')
    if (cai && !(existsSync(cai) && readFileSync(cai, 'utf8').includes('hg-day')))
      loi.push(
        'chưa cài hook kiểm trước khi đẩy — chạy `node scripts/git-hooks/cai-dat.mjs` rồi đẩy lại',
      )
  }
  if (loi.length) {
    console.error(
      `Chặn lệnh đẩy mã: ${loi.join('; ')}. Đừng tìm đường khác để lách; cần thật thì nói với ` +
        'chủ dự án để họ tự chạy.',
    )
    process.exit(2)
  }
}
