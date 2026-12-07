// Xoá dữ liệu THỬ của luồng nhận hàng Kho ↔ Cung ứng (04–06/12/2026) — chủ dự án duyệt 07/12/2026.
//
// ĐÃ CHẠY 07/12/2026 trên DB thật. Chạy lại sẽ DỪNG ở bước kiểm kê (dữ liệu không còn) — giữ
// file làm vết + mẫu cho lần dọn sau. Không cờ = chỉ đếm; `--ghi` = xoá.
//   npx tsx --conditions=react-server --env-file=.env.local scripts/xoa-du-lieu-thu-1207.ts [--ghi]
//
// Ba nhóm (tồn ròng = 0 theo mã × trạng thái × kệ — script kiểm lại trước khi xoá):
//   1. PO-2026-0159 (đơn THẬT, giữ đơn): PNK-0280, PXK-0063, DCK-0001..0004, PNK-0282, PXK-0065
//      + 2 sự cố thử [PNK-0280] / [PNK-0282]. (Trước đó cùng ngày đã xoá tay PNK-0281, PXK-0064,
//      sự cố [PNK-0281] và ảnh "PNK-2026-0281 · phieu-giao-thu.png".)
//   2. Đơn thử PO-2026-0319 / 0320 + NCC "NCC THỬ NGHIỆM — Claude 06/12" + vật tư TEST-NH01..07
//      + mọi phiếu chạm TEST-NH (34) + sự cố của hai đơn + ảnh phiếu giao thử PNK-0283.
//   3. Phiếu thử kiểm tồn 04/12 trên NK-0194 / NK-0228: PNK-0256..0265, PXK-0035..0044.
//
// Thứ tự xoá: dòng sổ → phiếu → sự cố → ảnh (gỡ Storage qua filesRepo.purge) → đơn (dòng đơn
// cascade) → NCC → vật tư. Tồn là view trên warehouse_movements nên không có số tồn nào phải sửa.
// KK-2026-0004 (15/09) có chữ "thử" trong ghi chú nhưng là kiểm kê THẬT — không thuộc danh sách.
import { writeFileSync } from 'node:fs'
import { db } from '@/server/db'
import { filesRepo } from '@/modules/core/files/files.repo'
import type { FileBucket } from '@/modules/core/files/files.schema'
const ghi = process.argv.includes('--ghi')
const pad = (p: string, a: number, b: number) =>
  Array.from(
    { length: b - a + 1 },
    (_, i) => `${p}-2026-${String(a + i).padStart(4, '0')}`,
  )
const G1 = [
  'PNK-2026-0280',
  'PXK-2026-0063',
  'DCK-2026-0001',
  'DCK-2026-0002',
  'PNK-2026-0282',
  'DCK-2026-0003',
  'DCK-2026-0004',
  'PXK-2026-0065',
]
const G3 = [...pad('PNK', 256, 265), ...pad('PXK', 35, 44)]
const PO159 = 'e22abc75-389e-4b57-9a9e-17bf7d81c8b2'
const POT = [
  '033a4983-98f0-4ff0-ba5b-1ecef478f3f5',
  '152425f8-856d-41ee-9dcd-9fd6b83f83f9',
]
const NCC = '3653937b-b916-4156-a7db-867e0b685e19'
function chk<T>(
  r: { data: T | null; error: { message: string } | null },
  what: string,
): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`)
  return r.data as T
}
async function main() {
  const mats = chk(
    await db().from('warehouse_materials').select('*').like('code', 'TEST-NH%'),
    'mat',
  )
  if (mats.length !== 7) throw new Error('mat ' + mats.length)
  const matIds = mats.map((m) => m.id)
  const mvT = chk(
    await db().from('warehouse_movements').select('doc_id').in('material_id', matIds),
    'mvT',
  )
  if (mvT.some((m) => !m.doc_id)) throw new Error('dòng TEST-NH không có phiếu')
  const g2Ids = [...new Set(mvT.map((m) => m.doc_id as string))]
  const g13 = chk(
    await db()
      .from('warehouse_docs')
      .select('id,code')
      .in('code', [...G1, ...G3]),
    'g13',
  )
  if (g13.length !== G1.length + G3.length) throw new Error('g13 ' + g13.length)
  const docIds = [...new Set([...g2Ids, ...g13.map((d) => d.id)])]
  const docs = chk(await db().from('warehouse_docs').select('*').in('id', docIds), 'docs')
  const mv = chk(
    await db().from('warehouse_movements').select('*').in('doc_id', docIds),
    'mv',
  )
  // tồn ròng 0 theo mã × trạng thái × kệ
  const s = new Map<string, number>()
  for (const m of mv) {
    const k = `${m.material_id}|${m.stock_status}|${m.bin_id}`
    s.set(k, (s.get(k) ?? 0) + (m.direction === 'in' ? 1 : -1) * Number(m.qty))
  }
  const lech = [...s].filter(([, v]) => Math.abs(v) > 1e-9)
  const iss1 = chk(
    await db()
      .from('supply_po_issues')
      .select('*')
      .eq('po_id', PO159)
      .or('description.ilike.[PNK-2026-0280]%,description.ilike.[PNK-2026-0282]%'),
    'iss1',
  )
  const iss2 = chk(
    await db().from('supply_po_issues').select('*').in('po_id', POT),
    'iss2',
  )
  const pos = chk(
    await db().from('supply_purchase_orders').select('*').in('id', POT),
    'pos',
  )
  const lines = chk(
    await db().from('supply_purchase_order_lines').select('*').in('po_id', POT),
    'lines',
  )
  const ncc = chk(await db().from('supply_suppliers').select('*').eq('id', NCC), 'ncc')
  const files = chk(
    await db()
      .from('files')
      .select('*')
      .is('deleted_at', null)
      .or(`filename.ilike.PNK-2026-0283%,purchase_order_id.in.(${POT.join(',')})`),
    'files',
  )
  console.log({
    docs: docs.length,
    g2: g2Ids.length,
    mv: mv.length,
    lech,
    iss1: iss1.length,
    iss2: iss2.length,
    pos: pos.map((p) => [p.code, p.status, p.note]),
    lines: lines.length,
    ncc: ncc.map((n) => n.name),
    files: files.map((f) => f.filename),
  })
  if (
    docs.length !== 62 ||
    lech.length ||
    iss1.length !== 2 ||
    pos.length !== 2 ||
    ncc.length !== 1
  )
    throw new Error('không khớp kiểm kê — dừng')
  if (!ghi) return
  writeFileSync(
    'scripts/_tmp/xoa-du-lieu-thu-1207.backup.json',
    JSON.stringify({ docs, mv, iss1, iss2, pos, lines, ncc, mats, files }, null, 1),
  )
  chk(
    await db().from('warehouse_movements').delete().in('doc_id', docIds).select('id'),
    'del mv',
  )
  chk(
    await db().from('warehouse_docs').delete().in('id', docIds).select('id'),
    'del docs',
  )
  console.log('phiếu xong')
  chk(
    await db()
      .from('supply_po_issues')
      .delete()
      .in(
        'id',
        [...iss1, ...iss2].map((i) => i.id),
      )
      .select('id'),
    'del iss',
  )
  console.log(
    'ảnh',
    await filesRepo.purge(
      files.map((f) => ({ id: f.id, bucket: f.bucket as FileBucket, path: f.path })),
    ),
  )
  chk(
    await db().from('supply_purchase_orders').delete().in('id', POT).select('id'),
    'del po',
  )
  console.log('đơn xong')
  chk(await db().from('supply_suppliers').delete().eq('id', NCC).select('id'), 'del ncc')
  chk(
    await db().from('warehouse_materials').delete().in('id', matIds).select('id'),
    'del mat',
  )
  console.log('XONG')
}
main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
