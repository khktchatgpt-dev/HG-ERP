/**
 * 10/12/2026 — TẠM gỡ vai `warehouse_staff` GÁN TAY (01/10) của 4 NV Cung ứng để họ không
 * ghi phiếu nhập / xuất kho nữa (Kho đã tự ghi). Nút Nhận hàng phía Cung ứng tự ẩn vì cùng kiểm
 * `warehouse.stock.write`. Gán lại: thêm `--tra-lai` (hoặc trang phân quyền).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/go-vai-kho-cung-ung-1210.ts [--apply] [--tra-lai]
 */
import { usersRepo } from '@/modules/core/users/users.repo'
import { rbacRepo } from '@/modules/core/rbac/rbac.repo'
import { rbacService, canAction } from '@/modules/core/rbac/rbac.service'

const APPLY = process.argv.includes('--apply')
const TRA_LAI = process.argv.includes('--tra-lai')
const ADMIN_ID = '2d47facc-c8ce-43ec-b5bc-6c9435825bc8'
const EMAILS = [
  'kehoach1@hoanggia.de',
  'kehoach2@hoanggia.de',
  'kehoach3@hoanggia.de',
  'kehoach4@hoanggia.de',
]

async function main() {
  const admin = await usersRepo.findById(ADMIN_ID)
  if (!admin || admin.role !== 'admin') throw new Error('không thấy tài khoản quản trị')
  const vai = (await rbacRepo.listRoles(true)).find((r) => r.key === 'warehouse_staff')
  if (!vai) throw new Error('không thấy vai warehouse_staff')
  // `--email=<địa chỉ>`: chỉ chạy cho một người (16/12: trả vai Kho riêng chị Nga).
  const chi = process.argv.find((a) => a.startsWith('--email='))?.slice(8)
  const ds = chi ? EMAILS.filter((e) => e === chi) : EMAILS
  if (chi && ds.length === 0) throw new Error(`${chi} không nằm trong danh sách`)
  for (const email of ds) {
    const u = await usersRepo.findByEmail(email)
    if (!u) throw new Error(`không thấy ${email}`)
    const cur = await rbacRepo.listManualRoleIds(u.id)
    const next = TRA_LAI
      ? [...new Set([...cur, vai.id])]
      : cur.filter((id) => id !== vai.id)
    const truoc = await canAction(u, 'warehouse.stock.write')
    console.log(`${email} ${u.name} · gán tay ${cur.length} vai · ghi phiếu: ${truoc}`)
    if (!APPLY) continue
    await rbacService.setUserManualRoles(admin, u.id, next)
    const sau = await canAction(
      (await usersRepo.findById(u.id))!,
      'warehouse.stock.write',
    )
    console.log(`  ✓ ghi phiếu sau: ${sau}`)
  }
  if (!APPLY) console.log('Dò khô — thêm --apply để ghi.')
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
