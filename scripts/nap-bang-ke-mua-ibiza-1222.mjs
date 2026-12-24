#!/usr/bin/env node
// Nạp BẢN NHÁP bảng kê mua theo sản phẩm (0329) cho 6 SP của lệnh 02/26-27 ROSCO
// (IBIZA) — B1, 22/12/2026. Dữ liệu: nap-bang-ke-mua-ibiza-1222.data.json, sinh từ
// sáu file BOM + đơn mua của lệnh (cùng mô hình với file Excel đã gửi rà).
//
//   Chạy thử, KHÔNG ghi:  node scripts/nap-bang-ke-mua-ibiza-1222.mjs
//   Ghi thật:             node scripts/nap-bang-ke-mua-ibiza-1222.mjs --ghi
//
// An toàn khi chạy lại: một trong 6 SP đã có dòng bảng kê thì DỪNG, không ghi thêm
// (chạy lại là ghi đôi). Ghi hai lượt (dòng → dòng nối mã); lượt hai hỏng thì xoá
// các dòng vừa ghi. Mọi dòng nạp vào đều "chưa rà" (reviewed_at trống).
import { createClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const GHI = process.argv.includes('--ghi')
const here = dirname(fileURLToPath(import.meta.url))
const die = (m) => {
  console.error('DỪNG — ' + m)
  process.exit(1)
}

// .env.local: thư mục dự án, hoặc thư mục cha (khi chạy từ một worktree).
function loadEnv() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY) return
  for (let d = resolve(here, '..'); ; d = dirname(d)) {
    const f = resolve(d, '.env.local')
    if (existsSync(f)) {
      for (const line of readFileSync(f, 'utf8').split(/\r?\n/)) {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
      }
      return
    }
    if (dirname(d) === d) return
  }
}
loadEnv()
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY
if (!url || !key)
  die('thiếu NEXT_PUBLIC_SUPABASE_URL hoặc SUPABASE_SECRET_KEY (.env.local)')
const db = createClient(url, key, { auth: { persistSession: false } })

const D = JSON.parse(
  readFileSync(resolve(here, 'nap-bang-ke-mua-ibiza-1222.data.json'), 'utf8'),
)
const dong = D.dong
if (dong.length !== D.kiem.so_dong)
  die(`file dữ liệu có ${dong.length} dòng, phần kiểm ghi ${D.kiem.so_dong}`)

// ── 1. Sản phẩm: mã trên dòng lệnh → đúng MỘT hồ sơ SP ──
const { data: lines, error: e1 } = await db
  .from('production_order_lines')
  .select('product_code, product_id')
  .eq('production_order_id', D.lenh.id)
if (e1) die('đọc dòng lệnh: ' + e1.message)
const spId = new Map()
for (const sp of D.san_pham) {
  const ids = [
    ...new Set(lines.filter((l) => l.product_code === sp.code).map((l) => l.product_id)),
  ]
  if (ids.length !== 1 || !ids[0])
    die(
      `SP ${sp.code} (${sp.ten}): dòng lệnh trỏ tới ${ids.length} hồ sơ SP — cần đúng một`,
    )
  spId.set(sp.code, ids[0])
}
const { data: sps, error: e2 } = await db
  .from('technical_products')
  .select('id, code, name')
  .in('id', [...spId.values()])
if (e2) die('đọc hồ sơ SP: ' + e2.message)
if (sps.length !== D.san_pham.length)
  die(`chỉ thấy ${sps.length}/${D.san_pham.length} hồ sơ SP`)

// ── 2. Mã vật tư: mọi mã trong file phải có trong danh mục ──
const codes = [...new Set(dong.flatMap((d) => d.ma.map((x) => x.code)))]
const maId = new Map()
const ngung = []
for (let i = 0; i < codes.length; i += 100) {
  const { data, error } = await db
    .from('warehouse_materials')
    .select('id, code, is_active')
    .in('code', codes.slice(i, i + 100))
  if (error) die('đọc danh mục vật tư: ' + error.message)
  for (const r of data) {
    maId.set(r.code, r.id)
    if (!r.is_active) ngung.push(r.code)
  }
}
const thieu = codes.filter((c) => !maId.has(c))
if (thieu.length)
  die(
    `${thieu.length} mã không còn trong danh mục (đổi mã / gộp mã sau khi dựng file?): ${thieu.join(', ')}`,
  )

// ── 3. Dựng dòng ──
const needs = []
const links = []
for (const d of dong) {
  const id = randomUUID()
  needs.push({
    id,
    product_id: spId.get(d.sp),
    group_name: d.group_name,
    name: d.name,
    spec: d.spec,
    unit: d.unit,
    qty_per_product: d.qty_per_product,
    buy_unit: d.buy_unit,
    per_buy_unit: d.per_buy_unit,
    shared_name: d.shared_name,
    no_compare: d.no_compare,
    no_compare_reason: d.no_compare_reason,
    uncertain: d.uncertain,
    source: d.source,
    source_note: d.source_note || null,
    note: d.note,
    question: d.question,
    question_to: d.question_to,
    sort_order: d.sort_order,
  })
  for (const x of d.ma)
    links.push({
      need_id: id,
      material_id: maId.get(x.code),
      spec_match: x.spec_match ?? null,
      is_suggestion: !!x.goi_y,
    })
}
const soNoi = links.filter((l) => !l.is_suggestion).length
const soGoiY = links.length - soNoi
if (soNoi !== D.kiem.dong_noi || soGoiY !== D.kiem.dong_noi_goi_y)
  die(
    `dòng nối ${soNoi} + gợi ý ${soGoiY} khác phần kiểm ${D.kiem.dong_noi} + ${D.kiem.dong_noi_goi_y}`,
  )

console.log(`Lệnh ${D.lenh.ten} — bản nháp bảng kê mua`)
for (const sp of D.san_pham) {
  const p = sps.find((x) => x.id === spId.get(sp.code))
  const n = needs.filter((x) => x.product_id === p.id).length
  if (n !== sp.so_dong) die(`SP ${sp.code}: dựng ${n} dòng, file ghi ${sp.so_dong}`)
  console.log(`  ${String(n).padStart(3)} dòng · ${p.code} · ${p.name}`)
}
console.log(
  `  = ${needs.length} dòng · ${soNoi} dòng nối mã đã có đơn · ${soGoiY} mã gợi ý · ${codes.length} mã khác nhau` +
    (ngung.length ? ` · ${ngung.length} mã đang Ngừng dùng: ${ngung.join(', ')}` : ''),
)

// ── 4. Bảng đã có chưa, đã nạp chưa ──
const { count, error: e3 } = await db
  .from('supply_product_needs')
  .select('id', { count: 'exact', head: true })
  .in('product_id', [...spId.values()])
if (e3 || count == null) {
  const msg = `chưa đọc được bảng supply_product_needs (${e3?.message ?? 'không rõ'}) — migration 0329 chưa áp?`
  if (GHI) die(msg)
  console.log('\nCHẠY THỬ — KHÔNG GHI. Lưu ý: ' + msg)
  process.exit(0)
}
if (count > 0)
  die(
    `6 SP này đã có ${count} dòng bảng kê — không nạp đè. Muốn nạp lại thì xoá các dòng đó trước.`,
  )
if (!GHI) {
  console.log(
    '\nCHẠY THỬ — KHÔNG GHI. Bảng đã có và đang trống cho 6 SP này. Thêm --ghi để ghi thật.',
  )
  process.exit(0)
}

// ── 5. Ghi ──
const { error: e4 } = await db.from('supply_product_needs').insert(needs)
if (e4) die('ghi dòng bảng kê: ' + e4.message + ' (chưa ghi gì)')
const { error: e5 } = await db.from('supply_product_need_materials').insert(links)
if (e5) {
  const { error: e6 } = await db
    .from('supply_product_needs')
    .delete()
    .in(
      'id',
      needs.map((x) => x.id),
    )
  die(
    'ghi dòng nối mã: ' +
      e5.message +
      (e6
        ? ` — VÀ gỡ ${needs.length} dòng vừa ghi cũng hỏng (${e6.message}): phải xoá tay`
        : ' — đã gỡ các dòng vừa ghi, DB như cũ'),
  )
}
const { count: c1 } = await db
  .from('supply_product_needs')
  .select('id', { count: 'exact', head: true })
  .in('product_id', [...spId.values()])
const { count: c2 } = await db
  .from('supply_product_need_materials')
  .select('id', { count: 'exact', head: true })
  .in(
    'need_id',
    needs.map((x) => x.id),
  )
console.log(
  `\nĐÃ GHI: ${c1} dòng bảng kê · ${c2} dòng nối mã (mong đợi ${needs.length} · ${links.length}).`,
)
if (c1 !== needs.length || c2 !== links.length)
  die('số đọc lại KHÁC số đã gửi — kiểm tay.')
