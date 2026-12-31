/**
 * 10/12/2026 — Hồ Hiệp Ý Phương vào Phòng Nhân sự hôm nay.
 * (1) Hồ sơ NV qua đúng `bienDongService.tuyenVao` (mã KCC tự cấp, ca Văn phòng, ngày sinh + SĐT).
 * (2) DÙNG LẠI tài khoản hrm1@hoanggia.de (Trương Văn Hùng, Trưởng phòng HR, đã xoá 01/09,
 *     chưa đăng nhập lần nào): khôi phục → đổi tên, vai employee (BỎ quyền Trưởng phòng),
 *     chức danh NV Nhân sự, SĐT, gắn hồ sơ NV; 40 thông báo cũ của anh Hùng đánh dấu đã đọc.
 * Mật khẩu: sinh NGẪU NHIÊN, KHÔNG in ra — quản trị đặt mật khẩu thật ở Quản trị người dùng
 * → "Đặt lại mật khẩu" (bắt đổi ở lần đăng nhập đầu).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/tao-nv-y-phuong-hrm1-1210.ts [--apply]
 */
import { randomBytes } from 'node:crypto'
import { db } from '@/server/db'
import { usersRepo } from '@/modules/core/users/users.repo'
import { usersService } from '@/modules/core/users/users.service'
import { bienDongService } from '@/modules/dept/hr/cham-cong/bien-dong.service'
import { chamCongRepo } from '@/modules/dept/hr/cham-cong/cham-cong.repo'
import { todayVn } from '@/lib/date-vn'

const APPLY = process.argv.includes('--apply')
const EMAIL = 'hrm1@hoanggia.de'
const TEN = 'Hồ Hiệp Ý Phương'
const CA_VAN_PHONG = '4739d14e-535c-469d-87ad-a46cdca48e85'

async function main() {
  const sb = db()
  const admin = await usersRepo.findByEmail('admin@hg.com')
  if (!admin) throw new Error('thiếu admin')
  const { data: tk } = await sb.from('users').select('id, email, name, role, title, department_id, is_active, deleted_at, employee_id, last_login_at').eq('email', EMAIL).single() // prettier-ignore
  if (!tk) throw new Error(`không thấy ${EMAIL}`)
  console.log('Tài khoản hiện:', tk)
  if (tk.last_login_at) throw new Error(`${EMAIL} đã từng đăng nhập — dừng, hỏi lại`)
  const emps = await chamCongRepo.employees()
  const trung = emps.find((e) => e.full_name.toLowerCase() === TEN.toLowerCase())
  if (trung) throw new Error(`Đã có hồ sơ ${trung.code} ${trung.full_name}`)
  const homNay = todayVn()
  console.log(
    `Sẽ tuyển ${TEN} · Phòng Nhân Sự · NV Nhân sự · ca Văn phòng · vào ${homNay}`,
  )
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

  const nv = await bienDongService.tuyenVao(admin, {
    khong_cham: true,
    code: 'KCC-021', // mã đã cấp lúc chạy 10/12; nay tuyenVao bắt buộc gửi mã
    full_name: TEN,
    hire_date: homNay,
    team: 'Phòng Nhân Sự',
    shift_id: CA_VAN_PHONG,
    job_title: 'NV Nhân sự',
    note: 'Email cá nhân: hohiepyphuong.ps@gmail.com',
    ca_nhan: { birth_date: '2004-07-19', phone: '0772031255' },
  })
  console.log(`✓ Hồ sơ NV ${nv.code} (id ${nv.id}) · lưu cá nhân: ${nv.luuRieng}`)

  if (tk.deleted_at) await usersService.restore(admin, tk.id)
  await usersService.update(admin, tk.id, {
    name: TEN,
    role: 'employee',
    title: 'NV Nhân sự',
    is_active: true,
  })
  await usersService.resetPassword(admin, tk.id, randomBytes(24).toString('base64url'), 'Giao tài khoản cho Hồ Hiệp Ý Phương') // prettier-ignore
  const u = await sb.from('users').update({ phone: '0772031255', employee_id: nv.id }).eq('id', tk.id) // prettier-ignore
  if (u.error) console.log('  (không ghi được SĐT / gắn hồ sơ:', u.error.message, ')')
  const n = await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', tk.id).is('read_at', null) // prettier-ignore
  if (n.error) console.log('  (không đánh dấu được thông báo cũ:', n.error.message, ')')
  const { data: sau } = await sb.from('users').select('email, name, role, title, is_active, deleted_at, employee_id, phone').eq('id', tk.id).single() // prettier-ignore
  const { data: vai } = await sb.from('user_roles').select('source, roles(key)').eq('user_id', tk.id) // prettier-ignore
  console.log('✓ Tài khoản sau:', sau, 'vai:', JSON.stringify(vai))
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
