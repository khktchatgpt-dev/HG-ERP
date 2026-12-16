/**
 * VẢI VPR-F258 (VAI0262) — 3 đơn Vipora PO-0048/0049/0050 bị ghi "nhận đủ" trọn số đặt
 * ở lượt nạp dữ liệu 11/09 (Quản trị viên), nên Kho không tìm thấy đơn để nhận chuyến mới.
 * Chủ dự án duyệt 12/12/2026: sửa về số vải THẬT đã về tới 02/12 theo sổ Excel Cung ứng.
 *
 *   đh1 PO-0048 6.045 m · đh2 PO-0049 13.011 m · PO-0050 3.108 m (28/11 + 02/12) = 22.164 m
 *
 * Thứ tự: (1) phiếu kiểm kê KK-2026-0004 (15/09, đưa tồn về 0) chỉ trừ 22.164 thay vì
 * 28.841,4 — giữ nghĩa "vải về trước đó đã cấp hết", tồn tạm thành 6.677,4;
 * (2) sửa 3 PNK tại chỗ qua suaPhieuService (đòi tồn đủ để bớt — vì vậy làm sau (1)) →
 * tồn về 0, đơn mua tự tính lại "đã về" và mở lại. Chuyến 10/12 (1.723 m) Kho tự ghi.
 *
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/sua-vai-vipora-f258-1212.ts [--apply]
 */
import { db } from '@/server/db'
import { usersRepo } from '@/modules/core/users/users.repo'
import { suaPhieuService } from '@/modules/dept/warehouse/sua-phieu.service'

const APPLY = process.argv.includes('--apply')
const ADMIN_ID = '2d47facc-c8ce-43ec-b5bc-6c9435825bc8'
const VAI = '8bba9154-5e5a-463a-baf2-9abbc134f017'
const KK_MV = 'a8623857-5e24-4c44-ba6b-6aefd3ad3951'
const KK_DOC = 'a50b6720-f7a4-4beb-8512-33c6ce66145f'
const KK_CU = 28841.4
const KK_MOI = 22164
const LY_DO = 'Nạp dữ liệu 11/09 ghi nhận đủ trọn đơn; sửa về số vải thật đã về tới 02/12 theo sổ Cung ứng (chủ dự án duyệt 12/12/2026)' // prettier-ignore

const PNK: { doc: string; code: string; thuc: number; mv: [string, number][] }[] = [
  { doc: '58eea468-8d62-4f00-852f-7051704fd1e4', code: 'PNK-2026-0024 (PO-0048)', thuc: 6045, mv: [['9f8ac227-277c-4a79-aa50-0afeeb35b9be', 1617], ['2c614b6b-43d2-40b7-aa52-ea2e11da1cc9', 2376], ['23bd5afb-682b-4c6a-b702-dfda6b273c39', 3062.4]] }, // prettier-ignore
  { doc: 'ce09af04-16f7-4b75-a7b8-16357030012e', code: 'PNK-2026-0042 (PO-0049)', thuc: 13011, mv: [['cac92437-70dd-476d-a089-a30ffe61b0f4', 3828], ['7eff3f0d-1fd7-4f3c-b466-3d628d5956ee', 5742], ['77d4f00f-171f-47c9-8d65-2820d031d83d', 4732.8]] }, // prettier-ignore
  { doc: '722c9ceb-6720-43fd-93c3-ed2102453b61', code: 'PNK-2026-0043 (PO-0050)', thuc: 3108, mv: [['250b4072-65c1-4774-a76c-746ad6622b8d', 3590.4], ['358a7b9d-2047-4fcc-87da-930ff98e5578', 1108.8], ['538c6335-309a-416c-bb79-52b0da45d392', 2784]] }, // prettier-ignore
]

const r1 = (n: number) => Math.round(n * 10) / 10
function chia(p: (typeof PNK)[number]) {
  const tong = p.mv.reduce((s, [, q]) => s + q, 0)
  const out = p.mv.map(([id, q]) => ({ id, truoc: q, qty: r1((q * p.thuc) / tong) }))
  out[out.length - 1].qty = r1(p.thuc - out.slice(0, -1).reduce((s, x) => s + x.qty, 0))
  return out
}

async function onHand() {
  const { data } = await db().from('warehouse_stock').select('on_hand').eq('material_id', VAI).single() // prettier-ignore
  return Number(data?.on_hand ?? 0)
}

async function main() {
  const sb = db()
  if (PNK.reduce((s, p) => s + p.thuc, 0) !== KK_MOI) throw new Error('tổng ≠ 22.164')
  const { data: kk } = await sb.from('warehouse_movements').select('qty').eq('id', KK_MV).single() // prettier-ignore
  console.log(`Tồn hiện: ${await onHand()} · KK-2026-0004 dòng vải: ${kk?.qty}`)
  for (const p of PNK) {
    const { data: cur } = await sb.from('warehouse_movements').select('id, qty').eq('doc_id', p.doc) // prettier-ignore
    const c = chia(p)
    for (const x of c) {
      const now = cur?.find((m) => m.id === x.id)
      if (!now || Number(now.qty) !== x.truoc) throw new Error(`${p.code}: dòng ${x.id} không còn ${x.truoc} (đang ${now?.qty})`) // prettier-ignore
    }
    console.log(`  ${p.code}: ${c.map((x) => `${x.truoc} → ${x.qty}`).join(' · ')} = ${c.reduce((s, x) => s + x.qty, 0)}`) // prettier-ignore
  }
  if (Number(kk?.qty) !== KK_CU) throw new Error('KK đã đổi — dừng')
  if (!APPLY) return console.log('Dò khô — thêm --apply để ghi.')

  // (1) Phiếu kiểm kê 15/09
  const e1 = await sb.from('warehouse_movements').update({ qty: KK_MOI }).eq('id', KK_MV)
  if (e1.error) throw new Error(e1.error.message)
  const e2 = await sb.from('warehouse_stocktake_lines').update({ system_qty: KK_MOI, diff: -KK_MOI }).eq('doc_id', KK_DOC).eq('material_id', VAI) // prettier-ignore
  if (e2.error) throw new Error(e2.error.message)
  const { data: d } = await sb
    .from('warehouse_docs')
    .select('note')
    .eq('id', KK_DOC)
    .single()
  await sb.from('warehouse_docs').update({ note: `${d?.note ?? ''}\n12/12/2026: VAI0262 sửa trừ 28.841,4 → 22.164 m vì 3 PNK Vipora (0024/0042/0043) sửa về số vải thật.` }).eq('id', KK_DOC) // prettier-ignore
  console.log(`✓ KK-2026-0004 vải: ${KK_CU} → ${KK_MOI} · tồn ${await onHand()}`)

  // (2) Ba phiếu nhập
  const admin = await usersRepo.findById(ADMIN_ID)
  if (!admin) throw new Error('thiếu admin')
  for (const p of PNK) {
    const r = await suaPhieuService.suaSoLuong(admin, p.doc, { lines: chia(p).map((x) => ({ id: x.id, qty: x.qty })), reason: LY_DO }) // prettier-ignore
    console.log(`✓ ${p.code}: ${r.tom_tat}`)
  }
  console.log(`Tồn sau cùng: ${await onHand()}`)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
