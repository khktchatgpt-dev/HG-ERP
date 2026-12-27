#!/usr/bin/env node
/**
 * Hook pre-push của git. Cài bằng `node scripts/git-hooks/cai-dat.mjs` (chép vào .git/hooks
 * nên mọi worktree cùng dùng). Git đưa qua stdin mỗi nhánh một dòng:
 * `<ref máy> <sha máy> <ref GitHub> <sha GitHub>`. Thoát khác 0 là không đẩy gì.
 * Soát hỏng giữa chừng cũng CHẶN: thà báo nhầm còn hơn lọt.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { laNhanhBaoVe, soatNhatKy } from './quy-tac-day.mjs'

const KHONG = /^0+$/
function git(...a) {
  return spawnSync('git', a, { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 })
}

function docFile(commit, file) {
  const r = spawnSync('git', ['cat-file', 'blob', `${commit}:${file}`], {
    maxBuffer: 1024 ** 3,
  })
  if (r.status !== 0) throw new Error(`không đọc được ${file}`)
  return r.stdout
}

const chan = []
try {
  for (const dong of readFileSync(0, 'utf8').split('\n')) {
    if (!dong.trim()) continue
    const [, shaMay, refXa, shaXa] = dong.trim().split(/\s+/)
    const ten = refXa.replace(/^refs\/heads\//, '')
    if (KHONG.test(shaMay)) {
      if (laNhanhBaoVe(refXa)) chan.push(`Không được xoá nhánh "${ten}" trên GitHub.`)
      continue
    }
    const coXa =
      !KHONG.test(shaXa) && git('cat-file', '-e', `${shaXa}^{commit}`).status === 0
    if (laNhanhBaoVe(refXa) && !KHONG.test(shaXa)) {
      if (!coXa || git('merge-base', '--is-ancestor', shaXa, shaMay).status !== 0)
        chan.push(
          `Đẩy đè lên "${ten}": GitHub có commit mà bản này chưa có. ` +
            'Chạy `git fetch`, gộp origin/main vào rồi đẩy lại.',
        )
    }
    const r = git(
      ...[
        '-c',
        'core.quotepath=false',
        'log',
        '-p',
        '--cc',
        '-U0',
        '--no-color',
        '--no-ext-diff',
      ],
      ...[
        '--no-textconv',
        '--no-renames',
        '--src-prefix=a/',
        '--dst-prefix=b/',
        '--format=@@COMMIT@@%H%n%B',
        shaMay,
      ],
      ...['--not', '--remotes', ...(coXa ? [shaXa] : [])],
    )
    if (r.status !== 0) throw new Error(r.stderr || String(r.error))
    for (const x of soatNhatKy(r.stdout, docFile))
      chan.push(
        `${x.lyDo}: ${x.file}${x.dong ? `:${x.dong}` : ''} (commit ${x.commit.slice(0, 8)})`,
      )
  }
} catch (e) {
  chan.push(`Không soát được nên chưa cho đẩy: ${e.message}`)
}

if (chan.length) {
  const ds = [...new Set(chan)]
  console.error('\n✋ CHƯA ĐẨY — hook chặn đẩy nhầm của HG-ERP:\n')
  for (const x of ds.slice(0, 20)) console.error(`  • ${x}`)
  if (ds.length > 20) console.error(`  … và ${ds.length - 20} chỗ nữa`)
  console.error(
    '\nDữ liệu nhạy cảm phải gỡ khỏi CẢ commit (xoá ở commit sau vẫn còn trong lịch sử).\n' +
      'Luật: scripts/git-hooks/quy-tac-day.mjs\n',
  )
  process.exit(1)
}
