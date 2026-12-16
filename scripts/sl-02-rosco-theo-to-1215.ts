/**
 * CẬP NHẬT SL lệnh 02/26-27 - ROSCO (IBIZA) + đơn "ROSCO IBIZA 02/26-27 (tạm)" theo
 * tờ ghi tay chị Nga gửi 15/12/2026: ghế xoay 8.960 · bàn CN 2.240 · ghế 1 (Băng 1)
 * 5.628 · ghế 3 (Sofa) 1.950 · bàn tròn 1.950 · bàn vuông 2.126. ERP đang thiếu
 * 36 bộ (nhóm bàn CN) và 86 bộ (nhóm còn lại).
 *
 * Phần tăng cộng vào dòng đợt "Còn lại (file chưa có ngày)" — các đợt có ngày là số
 * đã xuất / đã xếp. Lệnh đi qua `lsxLinesService.save` (rev+1 kèm lý do, giữ id dòng
 * nên bảng chi tiết + sổ thống kê không đứt). Đơn tạm: sửa thẳng qty 6 dòng (đơn
 * không gắn dòng lệnh, chưa giao).
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/sl-02-rosco-theo-to-1215.ts [--apply]
 */
import { lsxLinesService } from '@/modules/dept/production/lsx-lines.service'
import { usersRepo } from '@/modules/core/users/users.repo'
import { db } from '@/server/db'

const APPLY = process.argv.includes('--apply')
const LSX_ID = 'ade0b4a0-ad23-4302-b7f5-b95bcba2ee0c'
const SO_ID = 'f65fc2af-936a-4b9c-9fbb-289c983494a9'
const ACTOR = '2d47facc-c8ce-43ec-b5bc-6c9435825bc8' // Quản trị viên
const CON_LAI = 'Còn lại (file chưa có ngày)'
/** mã dòng lệnh → [SL cũ phải thấy, SL đúng theo tờ] */
const DUNG: Record<string, [number, number]> = {
  '2722875': [8816, 8960], // Ghế xoay
  '2722239': [2204, 2240], // Bàn chữ nhật
  'BN0229HG-IR': [5456, 5628], // Băng 1 = ghế 1
  '2723876-A': [1864, 1950], // Sofa = ghế 3
  '2723876-B': [1864, 1950], // Bàn tròn
  '2723874': [2040, 2126], // Bàn vuông
}

async function main() {
  const user = await usersRepo.findById(ACTOR)
  if (!user) throw new Error('không thấy tài khoản thực hiện')
  const sheet = await lsxLinesService.sheet(user, LSX_ID)
  if (sheet.groups.length !== 1) throw new Error(`lệnh có ${sheet.groups.length} nhóm, chờ 1`)
  const g = sheet.groups[0]
  type Line = (typeof g.lines)[number]
  const tong = new Map<string, number>()
  for (const l of g.lines as Line[]) tong.set(l.product_code, (tong.get(l.product_code) ?? 0) + Number(l.qty))
  const them: Record<string, number> = {}
  for (const [ma, [cu, dung]] of Object.entries(DUNG)) {
    if (tong.get(ma) !== cu) throw new Error(`${ma}: lệnh đang ${tong.get(ma)}, chờ ${cu} — đã có người sửa, dừng`)
    them[ma] = dung - cu
  }
  if (tong.size !== 6) throw new Error(`lệnh có ${tong.size} mã, chờ 6`)

  const out = (g.lines as Line[]).map((l, i) => {
    const cong = l.ship_label === CON_LAI ? (them[l.product_code] ?? 0) : 0
    if (cong) console.log(`${l.product_code.padEnd(12)} Còn lại ${l.qty} → ${Number(l.qty) + cong} (+${cong})`)
    return {
      id: l.id,
      product_id: l.product_id,
      sales_order_line_id: l.sales_order_line_id,
      product_code: l.product_code,
      customer_item_code: l.customer_item_code,
      name_foreign: l.name_foreign,
      name_vi: l.name_vi,
      name_customs: l.name_customs,
      barcode: l.barcode,
      unit: l.unit ?? '',
      qty: Number(l.qty) + cong,
      packing: l.packing,
      cbm: l.cbm,
      ship_date: l.ship_date,
      ship_label: l.ship_label,
      specs: l.specs ?? {},
      checks: l.checks ?? {},
      extras: l.extras ?? {},
      note: l.note,
      important_note: l.important_note,
      image_file_id: l.image_file_id,
      sort_order: i,
    }
  })
  const daCong = new Set(out.filter((l, i) => l.qty !== Number((g.lines as Line[])[i].qty)).map((l) => l.product_code))
  if (daCong.size !== 6) throw new Error(`chỉ ${daCong.size}/6 mã có dòng "${CON_LAI}"`)

  const { data: so } = await db().from('sales_order_lines').select('id,qty,sort_order').eq('order_id', SO_ID).order('sort_order')
  const thuTu = ['2722875', '2722239', 'BN0229HG-IR', '2723876-A', '2723876-B', '2723874']
  if (so?.length !== 6) throw new Error(`đơn có ${so?.length} dòng, chờ 6`)
  so.forEach((l, i) => {
    const [cu] = DUNG[thuTu[i]]
    if (Number(l.qty) !== cu) throw new Error(`đơn dòng ${i + 1}: ${l.qty} ≠ ${cu}`)
  })
  console.log('Đơn tạm:', so.map((l, i) => `${l.qty}→${DUNG[thuTu[i]][1]}`).join(' · '))
  if (!APPLY) return console.log('Dò khô — thêm --apply để lưu.')

  const res = await lsxLinesService.save(user, LSX_ID, {
    groups: [{ ...g, id: g.id, lines: out } as never],
    revision_note:
      'Cập nhật SL theo tờ chốt 15/12 (chị Nga): ghế xoay 8.960, bàn CN 2.240, Băng 1 5.628, Sofa 1.950, bàn tròn 1.950, bàn vuông 2.126. Phần tăng cộng vào đợt "Còn lại".',
  })
  console.log('Lệnh đã lưu:', res.groups.reduce((a, x) => a + x.lines.length, 0), 'dòng')
  for (const [i, l] of so.entries()) {
    const { error } = await db().from('sales_order_lines').update({ qty: DUNG[thuTu[i]][1] }).eq('id', l.id)
    if (error) throw error
  }
  console.log('Đơn tạm đã cập nhật 6 dòng.')
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
