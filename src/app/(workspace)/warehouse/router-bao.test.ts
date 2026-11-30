import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * CHUYỂN TRANG BẰNG MÃ TRONG KHU KHO PHẢI BÁO LỚP CHỜ (30/11/2026, chủ dự án:
 * "chuyển trang không có loading"). Khu Kho bật `LopTaiTrang` ở `WorkspaceShell`;
 * `router.push` / `replace` của `useRouter()` trần đi im lặng — đổi `?…` (lọc,
 * sang trang) thì khung chờ không hiện. Dùng `useRouterBao()` (`@/lib/tai-trang`).
 * Hỏng IM LẶNG, nên phải có test canh — cùng khuôn với khu Mua hàng.
 *
 * Ngoại lệ CÓ CHỦ Ý: `_erp/useTimUrl.ts` — ô tìm gõ-là-ra dùng replace trần, vì
 * lớp chờ nuốt phím và người dùng đang gõ dở.
 */
const GOC = join(process.cwd(), 'src', 'app', '(workspace)', 'warehouse')
const NGOAI_LE = ['_erp/useTimUrl.ts']

function tep(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return tep(p)
    return /\.(tsx?|jsx?)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : []
  })
}

describe('khu Kho: push/replace đi qua useRouterBao', () => {
  const vi = tep(GOC)
    .filter((f) => {
      const s = readFileSync(f, 'utf8')
      return (
        /\brouter\.(push|replace)\(/.test(s) &&
        /import \{[^}]*\buseRouter\b[^}]*\} from 'next\/navigation'/.test(s)
      )
    })
    .map((f) => relative(GOC, f).replaceAll('\\', '/'))
    .filter((f) => !NGOAI_LE.includes(f))
  it('không file nào gọi push/replace bằng useRouter trần', () => {
    expect(vi).toEqual([])
  })
})
