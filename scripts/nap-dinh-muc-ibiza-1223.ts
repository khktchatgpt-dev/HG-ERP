/**
 * NẠP ĐỊNH MỨC 6 MÃ IBIZA VÀO HỒ SƠ SẢN PHẨM — chạy thử 23/12/2026.
 * Chủ dự án: "thử xem sao nhưng chú ý không thay đổi của thống kê nếu khác vì đang ghi sản
 * lượng, … các vật tư cần đồng bộ với mã vật tư và bảng kê".
 *
 * Hai nguồn, hai luật:
 *   · KHUNG — khối "Quy cách" của 6 file BOM 23.10.26 (nap-dinh-muc-ibiza-1223.data.json).
 *     Quy cách, SL, kg theo file BOM. CỤM và TÊN đi theo bảng chi tiết Thống kê đang ghi sổ
 *     trên lệnh 02/26-27 ROSCO: chi tiết Thống kê đã đổi tên thì giữ tên Thống kê (tên BOM
 *     vào ghi chú), cụm lấy đúng cụm xưởng đang chia + SL cụm/SP — để lệnh SAU nạp ra đúng
 *     như bảng đang chạy. Chi tiết khung KHÔNG mang mã vật tư (chốt 21/11: khung không đặt
 *     theo định mức).
 *   · HÀNG MUA — bảng kê mua (`supply_product_needs`, 0329) đọc SỐNG lúc chạy: tên, ĐVT,
 *     định mức và mã vật tư đã gắn. Dòng "không so" (cắt từ tấm, BOM không ghi SL) KHÔNG
 *     mang mã: hồ sơ có mã là các màn Cung ứng nhân định mức ra số phải mua.
 *
 * KHÔNG đụng: `production_components`, `production_entries`, cụm đang có ở hồ sơ (chỉ THÊM
 * cụm, chỉ điền SL cụm/SP còn trống). Nhóm định mức cũ mà file BOM mới không nói tới thì
 * GIỮ (luật "replace" của màn Đọc file BOM). Dòng bảng kê KHÔNG có số lượng thì không vào
 * hồ sơ: lệnh sau tự nạp bảng chi tiết từ hồ sơ và bảng đó bắt SL > 0. Ghi qua đúng cửa của màn "Đọc file BOM"
 * (`bomAiService.apply`, replace) dưới tài khoản quản trị; trước khi ghi sao lưu toàn bộ
 * định mức + cụm cũ của 6 mã ra file để trả lại được.
 *
 *   TSX=<…>/node_modules/tsx/dist/cli.mjs   (máy này: bộ đệm npx; không có trong node_modules)
 *   node $TSX --conditions=react-server --env-file=.env.local scripts/nap-dinh-muc-ibiza-1223.ts <out-dir>
 *   … <out-dir> --ghi                       # sao lưu → ghi → đo lại
 *   … <out-dir> --khoi-phuc <file-sao-luu>  # trả hồ sơ về đúng bản sao lưu
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { db } from '@/server/db'
import { parseShape } from '@/lib/bom-calc'
import { normUnit } from '@/lib/bom-unit'
import { tinhCan } from '@/lib/npl-con-phai-dat'
import { usersRepo } from '@/modules/core/users/users.repo'
import { nplCanRaw } from '@/modules/dept/supply/npl-can.repo'
import { vatTuLenhRepo } from '@/modules/dept/supply/vat-tu-lenh.repo'
import { loadVatTuLenh } from '@/modules/dept/supply/vat-tu-lenh.service'
import { bomAiApplySchema } from '@/modules/dept/technical/bom-ai.schema'
import { bomAiService } from '@/modules/dept/technical/bom-ai.service'
import { productProfileRepo } from '@/modules/dept/technical/technical.repo'
import { productPartsBulkSchema } from '@/modules/dept/technical/technical.schema'
import { productsService } from '@/modules/dept/technical/technical.service'

/** Dấu nhận biết dòng do script này nạp — chạy lại thấy dấu là DỪNG (không ghi đôi). */
const DAU = 'BOM 23.10.26'
const QUAN_TRI = 'admin@hg.com'

type Khung = {
  cum: string
  ten: string
  loai: string
  a: number | null
  b: number | null
  dai: number | null
  phi_hao: number | null
  sl: number
  kg: number | null
  delta: number | null
  ghi_chu: string | null
}
type DuLieu = {
  lsx_id: string
  doi_ten: Record<string, Record<string, string>>
  cap_tay: Record<
    string,
    { bom_cum: string; bom_ten: string; tk_cum: string; tk_ten: string }[]
  >
  san_pham: { code: string; file: string; tong_kg: number | null; khung: Khung[] }[]
}
type Row = Record<string, unknown>
type Dong = Record<string, string | number | null>
type Khoi = { group_code: string; section_title: string; lines: Dong[] }
type TkPart = {
  id: string
  cluster: string | null
  name: string
  spec_thickness_mm: number | null
  spec_width_mm: number | null
  spec_length_mm: number | null
  wall_thickness_mm: number | null
  qty_per_unit: number
}

const die = (m: string): never => {
  console.error('DỪNG — ' + m)
  process.exit(1)
}
const chuan = (s: string | null | undefined) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const num = (v: unknown) => (v == null ? null : Number(v))
const r = (n: number, le = 4) => Math.round(n * 10 ** le) / 10 ** le
const cat = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

/** Đọc hết một bảng theo trang (PostgREST cắt 1000 dòng) — PHẢI có order ổn định. */
async function hetTrang(
  trang: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>,
): Promise<Row[]> {
  const out: Row[] = []
  for (let i = 0; ; i += 1000) {
    const { data, error } = await trang(i, i + 999)
    if (error) throw new Error(error.message)
    const rows = (data ?? []) as Row[]
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}
const bam = (o: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(o, (_k, v) => v as unknown))
    .digest('hex')
    .slice(0, 16)
/** id → dấu vân tay của dòng (khoá xếp ABC nên thứ tự cột không làm lệch). */
function vanTay(rows: Row[]): Map<string, string> {
  return new Map(
    rows.map((x) => [
      String(x.id),
      bam(Object.fromEntries(Object.entries(x).sort(([p], [q]) => p.localeCompare(q)))),
    ]),
  )
}
function soVanTay(truoc: Map<string, string>, sau: Map<string, string>) {
  let giu = 0
  const doi: string[] = []
  const mat: string[] = []
  for (const [id, h] of truoc) {
    const s = sau.get(id)
    if (s === undefined) mat.push(id)
    else if (s === h) giu++
    else doi.push(id)
  }
  const them = [...sau.keys()].filter((id) => !truoc.has(id))
  return { giu, doi, mat, them }
}

/* ── Đọc ─────────────────────────────────────────────────────────────────── */

async function docThongKe(lsxId: string) {
  const lines = await hetTrang((f, t) =>
    db()
      .from('production_order_lines')
      .select('id, product_id, qty, sort_order, cluster_id')
      .eq('production_order_id', lsxId)
      .order('id')
      .range(f, t),
  )
  const lineIds = lines.map((l) => String(l.id))
  const [comps, entries, boms] = await Promise.all([
    hetTrang((f, t) =>
      db()
        .from('production_components')
        .select('*')
        .in('production_order_line_id', lineIds)
        .order('id')
        .range(f, t),
    ),
    hetTrang((f, t) =>
      db()
        .from('production_entries')
        .select('*')
        .eq('production_order_id', lsxId)
        .order('id')
        .range(f, t),
    ),
    hetTrang((f, t) =>
      db()
        .from('production_order_boms')
        .select('production_order_id, product_id, material_code, qty_per_unit')
        .eq('production_order_id', lsxId)
        .order('product_id')
        .order('material_code')
        .range(f, t),
    ),
  ])
  return { lines, comps, entries, boms }
}

async function docHoSo(productIds: string[]) {
  const [parts, clusters, sps] = await Promise.all([
    hetTrang((f, t) =>
      db()
        .from('technical_product_parts')
        .select('*')
        .in('product_id', productIds)
        .order('id')
        .range(f, t),
    ),
    hetTrang((f, t) =>
      db()
        .from('technical_product_clusters')
        .select('*')
        .in('product_id', productIds)
        .order('id')
        .range(f, t),
    ),
    hetTrang((f, t) =>
      db()
        .from('technical_products')
        .select('id, code, name, bom_status, locked_at')
        .in('id', productIds)
        .order('id')
        .range(f, t),
    ),
  ])
  return { parts, clusters, sps }
}

/** Phía Cung ứng: số CẦN theo định mức hồ sơ (màn NPL theo lệnh) so với bảng kê mua. */
async function doCungUng(lsxId: string) {
  const [raw, vtl] = await Promise.all([nplCanRaw([lsxId]), loadVatTuLenh(lsxId)])
  const kq = tinhCan(raw)
  const canHs = new Map(kq.cans.map((c) => [c.ma.trim().toUpperCase(), c]))
  let khop = 0
  const lech: string[] = []
  const chiBk: string[] = []
  const daDung = new Set<string>()
  for (const v of vtl?.kq.vatTu ?? []) {
    if (v.can == null || v.ma.length === 0) continue
    const hs = v.ma
      .map((m) => canHs.get(m.code.trim().toUpperCase()))
      .filter((c) => c !== undefined)
    for (const c of hs) daDung.add(c.ma.trim().toUpperCase())
    const tong = hs.reduce((s, c) => s + c.can, 0)
    const ten = `${v.ma.map((m) => m.code).join('+')} ${cat(v.ten, 40)}`
    if (hs.length === 0) chiBk.push(`${ten} [${v.nhom}] cần ${r(v.can, 2)} ${v.dvtCan}`)
    else if (Math.abs(tong - v.can) <= 0.011 * Math.max(1, v.can)) khop++
    else
      lech.push(
        `${ten}: bảng kê ${r(v.can, 2)} ${v.dvtCan} · hồ sơ ${r(tong, 2)} ${hs[0].dvt}`,
      )
  }
  const chiHs = kq.cans
    .filter((c) => !daDung.has(c.ma.trim().toUpperCase()))
    .map((c) => `${c.ma} ${cat(c.ten, 40)} cần ${r(c.can, 2)} ${c.dvt}`)
  return {
    maCan: kq.cans.length,
    chuaMa: kq.chuaMa,
    chanQuyDoi: kq.chanQuyDoi,
    vatTuBangKe: (vtl?.kq.vatTu ?? []).filter((v) => v.can != null && v.ma.length > 0)
      .length,
    khop,
    lech,
    chiBk,
    chiHs,
  }
}

/* ── Dựng bản nháp ───────────────────────────────────────────────────────── */

const NHOM: Record<string, { g: string; title: string }> = {
  'MẶT BÀN': { g: 'PANEL', title: `MẶT BÀN (${DAU} · bảng kê mua)` },
  'NGŨ KIM': { g: 'NGU_KIM', title: `VẬT TƯ NGŨ KIM (${DAU} · bảng kê mua)` },
  NỆM: { g: 'CUSHION', title: `NỆM (${DAU} · bảng kê mua)` },
  VẢI: { g: 'FABRIC', title: `VẢI (${DAU} · bảng kê mua)` },
  'DÂY ĐAN': { g: 'DAY_DAN', title: `DÂY ĐAN (${DAU} · bảng kê mua)` },
  SƠN: { g: 'SON_HC', title: `SƠN TĨNH ĐIỆN (${DAU} · bảng kê mua)` },
  'BAO BÌ': { g: 'PACKAGING', title: `VẬT TƯ BAO BÌ (${DAU} · bảng kê mua)` },
  XỐP: { g: 'PACKAGING', title: `XỐP (${DAU} · bảng kê mua)` },
  'BỘ SỬA MẶT BÀN': { g: 'PACKAGING', title: `BỘ SỬA MẶT BÀN đóng kèm (${DAU})` },
  PHÔI: { g: 'OTHER', title: `PHÔI MUA SẴN (${DAU} · bảng kê mua)` },
}

function dungKhung(
  code: string,
  khung: Khung[],
  tk: TkPart[],
  d: DuLieu,
): { lines: Dong[]; ghep: string[]; tkDu: TkPart[] } {
  const con = new Set(tk.map((t) => t.id))
  const lay = (pred: (t: TkPart) => boolean): TkPart | null => {
    const t = tk.find((x) => con.has(x.id) && pred(x))
    if (t) con.delete(t.id)
    return t ?? null
  }
  const doi = d.doi_ten[code] ?? {}
  const tay = d.cap_tay[code] ?? []
  const cap = khung.map((k) => {
    const n = chuan(k.ten)
    const ct = tay.find((c) => c.bom_cum === k.cum && c.bom_ten === k.ten)
    if (ct) {
      const t = lay(
        (x) =>
          chuan(x.cluster) === chuan(ct.tk_cum) && chuan(x.name) === chuan(ct.tk_ten),
      )
      if (t) return { k, t, kieu: 'đổi tên' as const }
    }
    const t =
      lay((x) => chuan(x.name) === n && num(x.spec_length_mm) === k.dai) ??
      lay((x) => chuan(x.name) === n && Number(x.qty_per_unit) === k.sl) ??
      lay((x) => chuan(x.name) === n)
    if (t) return { k, t, kieu: 'tên' as const }
    const ten2 = doi[k.ten]
    const t2 = ten2 ? lay((x) => chuan(x.name) === chuan(ten2)) : null
    return t2 ? { k, t: t2, kieu: 'đổi tên' as const } : { k, t: null, kieu: null }
  })
  // Chi tiết BOM mà Thống kê chưa có: vào cụm xưởng mà các anh em cùng cụm BOM đang ở.
  const cumXuong = (bomCum: string): string | null => {
    const dem = new Map<string, number>()
    for (const c of cap)
      if (c.t?.cluster && c.k.cum === bomCum)
        dem.set(c.t.cluster, (dem.get(c.t.cluster) ?? 0) + 1)
    return [...dem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  }
  const ghep: string[] = []
  const lines = cap.map(({ k, t, kieu }) => {
    const shape = parseShape(k.loai)
    if (!shape) die(`${code}: không hiểu loại "${k.loai}" của "${k.ten}"`)
    const dac = shape === 'LA' || shape === 'TAM'
    const a = k.a ?? (dac ? k.delta : k.b)
    const ghiChu: string[] = []
    if (kieu === 'đổi tên') ghiChu.push(`File BOM ghi: ${k.ten} (${k.cum})`)
    if (!t) ghiChu.push('Bảng chi tiết lệnh 02/26-27 ROSCO chưa có chi tiết này')
    if (k.a == null) ghiChu.push('File BOM để trống ô Dày')
    else if (dac && k.delta != null && k.a !== k.delta)
      ghiChu.push(`File BOM ghi Dày ${k.a} nhưng δ ${k.delta}`)
    if (k.ghi_chu) ghiChu.push(k.ghi_chu)
    const qcB = `${k.a ?? '?'}x${k.b}x${k.dai} δ${k.delta}`
    const qcT = t
      ? `${t.spec_thickness_mm ?? '?'}x${t.spec_width_mm ?? '?'}x${t.spec_length_mm ?? '?'} δ${t.wall_thickness_mm ?? '?'}`
      : ''
    const lech = !t
      ? 'THỐNG KÊ CHƯA CÓ'
      : Number(t.qty_per_unit) !== k.sl
        ? `SL khác (${k.sl} · ${t.qty_per_unit})`
        : qcT.includes('?')
          ? 'Thống kê trống quy cách'
          : qcT !== qcB && k.a != null
            ? `quy cách khác (Thống kê ${qcT})`
            : ''
    ghep.push(
      `${(kieu ?? 'CHƯA').padEnd(8)} ${cat(`${k.cum} / ${k.ten}`, 46).padEnd(46)} ${qcB.padEnd(22)} → ${t ? cat(`${t.cluster} / ${t.name}`, 46).padEnd(46) : '—'.padEnd(46)} ${lech}`,
    )
    return {
      part_name: kieu === 'đổi tên' && t ? t.name.trim() : k.ten,
      cluster_name: t?.cluster ?? cumXuong(k.cum),
      material_kind: 'IR',
      profile_shape: shape,
      dim_a_mm: a,
      dim_b_mm: k.b,
      wall_thickness_mm: k.delta,
      cut_length_mm: k.dai,
      bend_waste_mm: k.phi_hao,
      qty: k.sl,
      weight_kg: k.kg == null ? null : r(k.kg, 4),
      note: ghiChu.length ? cat(ghiChu.join(' · '), 500) : null,
    } satisfies Dong
  })
  return { lines, ghep, tkDu: tk.filter((t) => con.has(t.id)) }
}

type Need = Awaited<ReturnType<typeof vatTuLenhRepo.needs>>[number]
type Lien = Awaited<ReturnType<typeof vatTuLenhRepo.links>>

/**
 * ĐVT của dòng có mã đi theo MÃ: bảng kê hay ghi "cái" cho thứ danh mục gọi là Thùng / Thanh /
 * Thẻ / Tấm / Bộ. Hai chữ khác nhau thì `convertPartNeed` không đổi được và màn "NPL theo lệnh"
 * của Cung ứng không ra số cần (đo 23/12: 51 dòng bao bì). Chỉ đổi cặp đếm chiếc 1–1 đã thấy
 * trong dữ liệu, và KHÔNG đổi khi bảng kê khai quy đổi mua (1 cuộn / 1 tấm lớn ≠ 1 chiếc).
 */
const DVT_DEM = new Set(['cai', 'con', 'chiec'])
const DVT_MA_DEM = new Set(['bo', 'thanh', 'thung', 'the', 'tam'])
function dvtTheoMa(bk: string | null, ma: string | null, coQuyDoiMua: boolean): boolean {
  if (coQuyDoiMua || !ma) return false
  const a = normUnit(bk)
  const b = normUnit(ma)
  if (a === b) return false
  return (DVT_DEM.has(a) && DVT_MA_DEM.has(b)) || (a === 'm' && b === 'met')
}

function dungMua(
  needs: Need[],
  lien: Lien,
  datTheoMa: Map<string, number>,
  soTenTheoMa: Map<string, number>,
): { khoi: Khoi[]; chon: string[]; boQua: string[] } {
  const mat = new Map(lien.mats.map((m) => [m.id, m]))
  const khoi = new Map<string, Khoi>()
  const chon: string[] = []
  const boQua: string[] = []
  for (const n of [...needs].sort((x, y) => x.sort_order - y.sort_order)) {
    // Dòng KHÔNG có số lượng không vào hồ sơ: lệnh sau tự nạp bảng chi tiết từ hồ sơ
    // (`bomRowsForLsx`) và bảng đó bắt SL > 0 — một dòng trống số là hỏng cả lượt nạp.
    if (n.qty_per_product == null) {
      boQua.push(`${n.group_name} · ${n.name.trim()}`)
      continue
    }
    const nh = NHOM[n.group_name ?? ''] ?? die(`nhóm bảng kê lạ: "${n.group_name}"`)
    const ls = lien.links.filter((l) => l.need_id === n.id)
    const chac = ls.filter((l) => !l.is_suggestion).map((l) => mat.get(l.material_id)!)
    const goiY = ls.filter((l) => l.is_suggestion).map((l) => mat.get(l.material_id)!)
    const khongSo = n.no_compare
    let ma: string | null = null
    let vi = ''
    if (khongSo) vi = chac.length ? 'không so → không mang mã' : ''
    else if (chac.length === 1) ma = chac[0].code
    else if (chac.length > 1) {
      // Nhiều mã cho một món: mã RIÊNG của món này trước (mã chung cho nhiều món là mã gộp);
      // còn ngang nhau thì mã đang được đặt nhiều nhất trên lệnh.
      const rieng = chac.filter((m) => (soTenTheoMa.get(m.id) ?? 0) === 1)
      const ung = rieng.length >= 1 ? rieng : chac
      const xep = [...ung].sort(
        (x, y) => (datTheoMa.get(y.id) ?? 0) - (datTheoMa.get(x.id) ?? 0),
      )
      const dau = datTheoMa.get(xep[0].id) ?? 0
      const nhi = xep[1] ? (datTheoMa.get(xep[1].id) ?? 0) : -1
      if (ung.length === 1 || dau > nhi) ma = xep[0].code
      vi = ma
        ? `chọn ${ma} trong ${chac.map((m) => m.code).join(', ')}`
        : `không chọn được giữa ${chac.map((m) => m.code).join(', ')}`
    }
    const ghiChu: string[] = []
    if (n.spec) ghiChu.push(`Quy cách ${n.spec}`)
    if (n.no_compare)
      ghiChu.push(
        `Không so cần–đặt: ${n.no_compare_reason ?? 'bảng kê đánh dấu không so'}`,
      )
    if (n.buy_unit && n.per_buy_unit)
      ghiChu.push(
        `Mua theo ${n.buy_unit}: ${n.per_buy_unit} ${n.unit ?? ''} / đơn vị mua`,
      )
    const khac = chac.filter((m) => m.code !== ma).map((m) => m.code)
    if (khac.length)
      ghiChu.push(`${ma ? 'Mã khác đang mua' : 'Mã đang mua'}: ${khac.join(', ')}`)
    if (goiY.length)
      ghiChu.push(`Mã gợi ý, chưa rà: ${goiY.map((m) => m.code).join(', ')}`)
    if (n.uncertain) ghiChu.push('Bảng kê mua: chưa chắc, chờ rà')
    if (n.note) ghiChu.push(n.note)

    let dvt = n.unit
    const maChon = ma ? chac.find((m) => m.code === ma) : null
    if (maChon && dvtTheoMa(n.unit, maChon.unit, !!n.buy_unit)) {
      ghiChu.push(`Bảng kê ghi ĐVT ${n.unit ?? '—'}, hồ sơ ghi theo ĐVT của mã`)
      dvt = maChon.unit
    }
    const line: Dong = {
      part_name: cat(n.name.trim(), 300),
      material_code: ma,
      qty: n.qty_per_product,
      unit: dvt,
      note: ghiChu.length ? cat(ghiChu.join(' · '), 500) : null,
    }
    // Mặt bàn ghi quy cách "dày*rộng*dài" — tách ra ba ô kích thước cho Kỹ thuật đọc.
    const m3 =
      n.group_name === 'MẶT BÀN' && n.spec
        ? n.spec.match(/^(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)\*(\d+(?:\.\d+)?)$/)
        : null
    if (m3) {
      line.dim_a_mm = Number(m3[1])
      line.dim_b_mm = Number(m3[2])
      line.cut_length_mm = Number(m3[3])
    }
    const key = `${nh.g}|${nh.title}`
    const k = khoi.get(key) ?? { group_code: nh.g, section_title: nh.title, lines: [] }
    k.lines.push(line)
    khoi.set(key, k)
    if (vi) chon.push(`${cat(n.name, 44).padEnd(44)} ${vi}`)
  }
  // Thứ tự khối theo bảng NHOM (ruột SP ra ngoài), không theo thứ tự gặp.
  const thuTu = Object.values(NHOM).map((x) => `${x.g}|${x.title}`)
  return {
    khoi: [...khoi.entries()]
      .sort((x, y) => thuTu.indexOf(x[0]) - thuTu.indexOf(y[0]))
      .map(([, v]) => v),
    chon,
    boQua,
  }
}

/** Nhóm định mức cũ mà bản nháp không nói tới — GIỮ, như luật "replace" của màn Đọc file BOM. */
function nhomGiu(cu: Row[], khoi: Khoi[]): { nhom: string; dong: string[] }[] {
  const moi = new Set(khoi.map((k) => k.group_code))
  const out = new Map<string, string[]>()
  for (const x of cu) {
    const g = String(x.group_code)
    if (moi.has(g)) continue
    out.set(g, [...(out.get(g) ?? []), String(x.part_name)])
  }
  return [...out].map(([nhom, dong]) => ({ nhom, dong }))
}

/** zod lột im lặng khoá lạ — một ô gõ sai tên là mất số mà không ai biết. */
function kiemKhoi(code: string, khoi: Khoi[]) {
  bomAiApplySchema.parse({ mode: 'replace', sections: khoi })
  for (const k of khoi) {
    const p = productPartsBulkSchema.parse(k)
    k.lines.forEach((l, i) => {
      const out = p.lines[i] as Record<string, unknown>
      for (const key of Object.keys(l))
        if (l[key] != null && out[key] === undefined)
          die(`${code}: schema lột mất ô "${key}" của "${String(l.part_name)}"`)
    })
  }
}

/* ── Chính ───────────────────────────────────────────────────────────────── */

async function main() {
  const out = process.argv[2]
  if (!out || out.startsWith('--')) die('thiếu <out-dir>')
  const GHI = process.argv.includes('--ghi')
  const iKp = process.argv.indexOf('--khoi-phuc')
  mkdirSync(out, { recursive: true })

  const d = JSON.parse(
    readFileSync(resolve('scripts/nap-dinh-muc-ibiza-1223.data.json'), 'utf8'),
  ) as DuLieu
  const user = (await usersRepo.list()).find((u) => u.email === QUAN_TRI)
  if (!user) return die(`không thấy tài khoản ${QUAN_TRI}`)

  const codes = d.san_pham.map((s) => s.code)
  const { data: spRows, error: eSp } = await db()
    .from('technical_products')
    .select('id, code, name, bom_status, locked_at')
    .in('code', codes)
  if (eSp) throw new Error(eSp.message)
  const sp = new Map((spRows ?? []).map((p) => [p.code, p]))
  for (const c of codes) if (!sp.has(c)) die(`không thấy hồ sơ ${c}`)
  const productIds = codes.map((c) => sp.get(c)!.id)

  if (iKp > 0) return khoiPhuc(process.argv[iKp + 1], user.id, productIds)

  const [tkTruoc, hsTruoc, cuTruoc] = await Promise.all([
    docThongKe(d.lsx_id),
    docHoSo(productIds),
    doCungUng(d.lsx_id),
  ])

  // Bảng chi tiết của Thống kê: các đợt của cùng một SP giống nhau → lấy dòng lệnh đầu.
  const dongDau = new Map<string, string>()
  for (const l of [...tkTruoc.lines].sort(
    (x, y) => Number(x.sort_order) - Number(y.sort_order),
  ))
    if (l.product_id && !dongDau.has(String(l.product_id)))
      dongDau.set(String(l.product_id), String(l.id))

  const needs = await vatTuLenhRepo.needs(productIds)
  const lien = await vatTuLenhRepo.links(needs.map((n) => n.id))
  const dons = await vatTuLenhRepo.donCuaLenh(d.lsx_id)
  const dongDon = await vatTuLenhRepo.dongCuaDon(dons.map((x) => x.id))
  const datTheoMa = new Map<string, number>()
  for (const x of dongDon)
    if (x.material_id)
      datTheoMa.set(x.material_id, (datTheoMa.get(x.material_id) ?? 0) + x.qty)
  const tenTheoMa = new Map<string, Set<string>>()
  for (const l of lien.links) {
    if (l.is_suggestion) continue
    const n = needs.find((x) => x.id === l.need_id)
    if (!n) continue
    const s = tenTheoMa.get(l.material_id) ?? new Set<string>()
    s.add(chuan(n.name))
    tenTheoMa.set(l.material_id, s)
  }
  const soTenTheoMa = new Map([...tenTheoMa].map(([k, v]) => [k, v.size]))

  const nhap: {
    code: string
    product_id: string
    khoi: Khoi[]
    cum: { name: string; qty: number | null }[]
  }[] = []
  const bao: string[] = []
  for (const s of d.san_pham) {
    const p = sp.get(s.code)!
    const lineId = dongDau.get(p.id)
    const cuaDong = tkTruoc.comps.filter((c) => c.production_order_line_id === lineId)
    const tk: TkPart[] = cuaDong
      .filter((c) => c.kind === 'part' && c.group_code === 'FRAME')
      .map((c) => ({
        id: String(c.id),
        cluster: (c.cluster as string | null) ?? null,
        name: String(c.name ?? ''),
        spec_thickness_mm: num(c.spec_thickness_mm),
        spec_width_mm: num(c.spec_width_mm),
        spec_length_mm: num(c.spec_length_mm),
        wall_thickness_mm: num(c.wall_thickness_mm),
        qty_per_unit: Number(c.qty_per_unit),
      }))
    const cum = cuaDong
      .filter((c) => c.kind === 'assembly')
      .map((c) => ({ name: String(c.name ?? '').trim(), qty: num(c.qty_per_unit) }))
    const kh = dungKhung(s.code, s.khung, tk, d)
    const mua = dungMua(
      needs.filter((n) => n.product_id === p.id),
      lien,
      datTheoMa,
      soTenTheoMa,
    )
    const khoi: Khoi[] = [
      { group_code: 'FRAME', section_title: `Quy cách : (${DAU})`, lines: kh.lines },
      ...mua.khoi,
    ]
    kiemKhoi(s.code, khoi)
    nhap.push({ code: s.code, product_id: p.id, khoi, cum })

    const cu = hsTruoc.parts.filter((x) => x.product_id === p.id)
    const coMa = khoi.flatMap((k) => k.lines).filter((l) => l.material_code).length
    const tong = khoi.reduce((n, k) => n + k.lines.length, 0)
    bao.push(
      `\n══ ${s.code} · ${p.name} — hồ sơ cũ ${cu.length} dòng (${cu.filter((x) => x.material_code).length} có mã) → bản nháp ${tong} dòng (${coMa} có mã) · khung ${kh.lines.length} · kg khung ${r(
        kh.lines.reduce((n, l) => n + Number(l.weight_kg ?? 0), 0),
        3,
      )} (file ${s.tong_kg})`,
      `   Cụm theo xưởng: ${cum.map((c) => `${c.name} ×${c.qty ?? '?'}`).join(' · ')}`,
      '   KHUNG  BOM → bảng chi tiết Thống kê',
      ...kh.ghep.map((g) => '     ' + g),
      ...kh.tkDu.map(
        (t) =>
          `     THỐNG KÊ CÓ, BOM KHÔNG: ${t.cluster} / ${t.name} (${t.spec_thickness_mm ?? '?'}x${t.spec_width_mm ?? '?'}x${t.spec_length_mm ?? '?'} · SL ${t.qty_per_unit})`,
      ),
      ...khoi
        .slice(1)
        .map(
          (k) =>
            `   ${k.group_code.padEnd(10)} ${k.section_title} — ${k.lines.length} dòng, ${k.lines.filter((l) => l.material_code).length} có mã`,
        ),
      ...(mua.chon.length ? ['   Chọn mã:', ...mua.chon.map((c) => '     ' + c)] : []),
      ...(mua.boQua.length
        ? [`   Không đưa vào hồ sơ (bảng kê không có số lượng): ${mua.boQua.join('; ')}`]
        : []),
      ...nhomGiu(cu, khoi).map(
        (g) =>
          `   GIỮ nhóm cũ ${g.nhom} (${g.dong.length} dòng — file BOM mới không có khối này): ${g.dong.join('; ')}`,
      ),
    )
  }
  writeFileSync(resolve(out, 'ban-nhap.json'), JSON.stringify(nhap, null, 1), 'utf8')
  writeFileSync(resolve(out, 'ban-nhap.txt'), bao.join('\n') + '\n', 'utf8')
  console.log(bao.join('\n'))

  const inCu = (ten: string, c: Awaited<ReturnType<typeof doCungUng>>) => {
    console.log(
      `\n── Cung ứng ${ten}: định mức hồ sơ cho ${c.maCan} mã có số cần (ngũ kim + bao bì) · tên chưa mã ${JSON.stringify(c.chuaMa)} · không quy đổi được ${c.chanQuyDoi}`,
    )
    console.log(
      `   So với bảng kê mua (${c.vatTuBangKe} vật tư có mã và có số cần): khớp số cần ${c.khop} · lệch ${c.lech.length} · chỉ bảng kê có ${c.chiBk.length} · chỉ hồ sơ có ${c.chiHs.length}`,
    )
  }
  inCu('TRƯỚC', cuTruoc)

  if (process.argv.includes('--va-dvt')) {
    // Vá sau lượt ghi đầu: dòng đã nạp ↔ bản nháp theo đúng thứ tự; chỉ sửa ĐVT + ghi chú.
    const canSua: { product_id: string; id: string; unit: string | null; note: string | null; ten: string }[] = [] // prettier-ignore
    for (const n of nhap) {
      const daCo = hsTruoc.parts
        .filter(
          (x) =>
            x.product_id === n.product_id && String(x.section_title ?? '').includes(DAU),
        )
        .sort((x, y) => Number(x.sort_order) - Number(y.sort_order))
      const moi = n.khoi.flatMap((k) => k.lines.map((l) => ({ g: k.group_code, l })))
      if (daCo.length !== moi.length)
        die(
          `${n.code}: hồ sơ có ${daCo.length} dòng đã nạp, bản nháp ${moi.length} — không vá`,
        )
      moi.forEach(({ g, l }, i) => {
        const x = daCo[i]
        if (
          x.group_code !== g ||
          x.part_name !== l.part_name ||
          (x.material_code ?? null) !== (l.material_code ?? null)
        )
          die(`${n.code}: dòng ${i + 1} không khớp bản nháp (${String(x.part_name)})`)
        if (
          (x.unit ?? null) !== (l.unit ?? null) ||
          (x.note ?? null) !== (l.note ?? null)
        )
          canSua.push({
            product_id: n.product_id,
            id: String(x.id),
            unit: (l.unit as string | null) ?? null,
            note: (l.note as string | null) ?? null,
            ten: `${n.code} ${String(x.material_code)} ${String(x.unit)} → ${String(l.unit)}`,
          })
      })
    }
    for (const c of canSua) {
      const kq = await productProfileRepo.patchPart(c.product_id, c.id, {
        unit: c.unit,
        note: c.note,
      })
      if (!kq) die(`không sửa được dòng ${c.id}`)
    }
    const dem = new Map<string, number>()
    for (const c of canSua) {
      const k = c.ten.replace(/^\S+ \S+ /, '')
      dem.set(k, (dem.get(k) ?? 0) + 1)
    }
    console.log(
      `\nĐã sửa ĐVT ${canSua.length} dòng theo ĐVT của mã: ${[...dem].map(([k, v]) => `${k} ×${v}`).join(' · ')}`,
    )
    const [tkSau, cuSau] = await Promise.all([docThongKe(d.lsx_id), doCungUng(d.lsx_id)])
    const sC = soVanTay(vanTay(tkTruoc.comps), vanTay(tkSau.comps))
    const sE = soVanTay(vanTay(tkTruoc.entries), vanTay(tkSau.entries))
    console.log(
      `── Thống kê: bảng chi tiết ${sC.giu}/${tkTruoc.comps.length} nguyên (đổi ${sC.doi.length}, mất ${sC.mat.length}) · sổ ${sE.giu}/${tkTruoc.entries.length} nguyên (đổi ${sE.doi.length}, mất ${sE.mat.length}, thêm ${sE.them.length})`,
    )
    inCu('SAU KHI VÁ ĐVT', cuSau)
    for (const l of cuSau.lech) console.log('   LỆCH  ', l)
    for (const l of cuSau.chiBk) console.log('   CHỈ BẢNG KÊ  ', l)
    for (const l of cuSau.chiHs) console.log('   CHỈ HỒ SƠ  ', l)
    return
  }

  if (!GHI) {
    console.log(
      `\nDÒ KHÔ — chưa ghi gì. Bản nháp: ${resolve(out, 'ban-nhap.txt')} · thêm --ghi để ghi.`,
    )
    return
  }

  /* ── Ghi ── */
  for (const p of hsTruoc.sps)
    if (p.locked_at) die(`hồ sơ ${String(p.code)} đang khoá — không ghi`)
  const daNap = new Set(
    hsTruoc.parts
      .filter((x) => String(x.section_title ?? '').includes(DAU))
      .map((x) => String(x.product_id)),
  )
  if (daNap.size === productIds.length)
    die('cả 6 hồ sơ đã mang dấu của lần nạp này — không ghi lần hai')

  const fileSaoLuu = resolve(
    out,
    `sao-luu-dinh-muc-ibiza-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`,
  )
  writeFileSync(
    fileSaoLuu,
    JSON.stringify(
      {
        luc: new Date().toISOString(),
        lsx_id: d.lsx_id,
        product_ids: productIds,
        ...hsTruoc,
      },
      null,
      1,
    ),
    'utf8',
  )
  console.log(
    `\nĐã sao lưu ${hsTruoc.parts.length} dòng định mức + ${hsTruoc.clusters.length} cụm → ${fileSaoLuu}`,
  )

  for (const n of nhap) {
    // Chạy lại sau một lượt đứt giữa chừng: mã đã nạp xong thì bỏ qua, không ghi đôi.
    if (daNap.has(n.product_id)) {
      console.log(`${n.code}: đã nạp ở lượt trước — bỏ qua`)
      continue
    }
    const kq = await bomAiService.apply(user, n.product_id, {
      mode: 'replace',
      sections: n.khoi,
    })
    // SL cụm/SP theo xưởng — chỉ điền ô còn trống, không đè số Kỹ thuật / kế hoạch đã khai.
    const cums = await productProfileRepo.clusters(n.product_id)
    let datSl = 0
    for (const c of n.cum) {
      const hs = cums.find((x) => chuan(x.name) === chuan(c.name))
      if (hs && hs.qty_per_product == null && c.qty && c.qty > 0) {
        await productsService.updateCluster(user, n.product_id, hs.id, {
          qty_per_product: c.qty,
        })
        datSl++
      }
    }
    console.log(
      `${n.code}: xoá ${kq.removed} dòng cũ · thêm ${kq.added} dòng · điền SL cụm/SP cho ${datSl} cụm`,
    )
  }

  /* ── Đo lại ── */
  const [tkSau, hsSau, cuSau] = await Promise.all([
    docThongKe(d.lsx_id),
    docHoSo(productIds),
    doCungUng(d.lsx_id),
  ])
  const sC = soVanTay(vanTay(tkTruoc.comps), vanTay(tkSau.comps))
  const sE = soVanTay(vanTay(tkTruoc.entries), vanTay(tkSau.entries))
  const sL = soVanTay(vanTay(tkTruoc.lines), vanTay(tkSau.lines))
  console.log(
    `\n── Thống kê sau khi ghi:\n   bảng chi tiết: ${sC.giu}/${tkTruoc.comps.length} dòng nguyên · đổi ${sC.doi.length} · mất ${sC.mat.length} · thêm ${sC.them.length}` +
      `\n   sổ sản lượng:  ${sE.giu}/${tkTruoc.entries.length} lượt nguyên · đổi ${sE.doi.length} · mất ${sE.mat.length} · thêm ${sE.them.length} (lượt mới do Thống kê ghi trong lúc chạy)` +
      `\n   dòng lệnh:     ${sL.giu}/${tkTruoc.lines.length} nguyên · đổi ${sL.doi.length}` +
      `\n   ảnh chụp định mức của lệnh: ${bam(tkTruoc.boms) === bam(tkSau.boms) ? 'nguyên' : 'ĐỔI'} (${tkSau.boms.length} dòng)`,
  )
  for (const id of [...sC.doi, ...sC.mat].slice(0, 10))
    console.log('   ⚠ bảng chi tiết đổi/mất:', id)
  for (const id of [...sE.doi, ...sE.mat].slice(0, 10))
    console.log('   ⚠ sổ đổi/mất:', id)

  const conCu = hsSau.parts.filter((x) => hsTruoc.parts.some((y) => y.id === x.id))
  console.log(
    `\n── Hồ sơ sau khi ghi: ${hsSau.parts.length} dòng (${hsSau.parts.filter((x) => x.material_code).length} có mã) · dòng cũ còn lại ${conCu.length} (${conCu.map((x) => `${String(x.group_code)}/${String(x.part_name)}`).join('; ') || 'không'}) · cụm ${hsTruoc.clusters.length} → ${hsSau.clusters.length}`,
  )
  for (const p of hsSau.sps) {
    const ps = hsSau.parts.filter((x) => x.product_id === p.id)
    const cs = hsSau.clusters.filter((x) => x.product_id === p.id)
    console.log(
      `   ${String(p.code)}: ${ps.length} dòng · trạng thái định mức ${String(p.bom_status)} · cụm: ${cs.map((c) => `${String(c.name)} ×${c.qty_per_product ?? '—'} (${ps.filter((x) => x.cluster_id === c.id).length} dòng)`).join(' · ')}`,
    )
  }
  inCu('SAU', cuSau)
  for (const l of cuSau.lech) console.log('   LỆCH  ', l)
  for (const l of cuSau.chiBk) console.log('   CHỈ BẢNG KÊ  ', l)
  for (const l of cuSau.chiHs) console.log('   CHỈ HỒ SƠ  ', l)
  writeFileSync(
    resolve(out, 'ket-qua.json'),
    JSON.stringify(
      { fileSaoLuu, thongKe: { sC, sE, sL }, cungUng: { truoc: cuTruoc, sau: cuSau } },
      null,
      1,
    ),
    'utf8',
  )
}

/** Trả hồ sơ 6 mã về đúng bản sao lưu: định mức cũ (đúng id), SL cụm/SP, trạng thái định mức. */
async function khoiPhuc(file: string | undefined, by: string, productIds: string[]) {
  if (!file || !existsSync(file)) return die('thiếu file sao lưu')
  const b = JSON.parse(readFileSync(file, 'utf8')) as {
    product_ids: string[]
    parts: Row[]
    clusters: Row[]
    sps: Row[]
  }
  if (b.product_ids.join() !== productIds.join())
    die('file sao lưu không phải của 6 mã này')
  for (const pid of productIds) await productProfileRepo.deleteAllParts(pid, by)
  for (let i = 0; i < b.parts.length; i += 200) {
    const { error } = await db()
      .from('technical_product_parts')
      .insert(b.parts.slice(i, i + 200) as never)
    if (error) throw new Error('chèn lại định mức: ' + error.message)
  }
  const cuId = new Set(b.clusters.map((c) => String(c.id)))
  const nay = await hetTrang((f, t) =>
    db()
      .from('technical_product_clusters')
      .select('id, name, product_id')
      .in('product_id', productIds)
      .order('id')
      .range(f, t),
  )
  let xoaCum = 0
  for (const c of nay.filter((x) => !cuId.has(String(x.id)))) {
    // Cụm do lần nạp tạo: chỉ xoá khi không dòng lệnh / dòng đơn bán nào đã nối vào (0320).
    const [lsxNoi, donNoi] = await Promise.all([
      db()
        .from('production_order_lines')
        .select('id', { count: 'exact', head: true })
        .eq('cluster_id', String(c.id)),
      db()
        .from('sales_order_lines')
        .select('id', { count: 'exact', head: true })
        .eq('cluster_id', String(c.id)),
    ])
    if ((lsxNoi.count ?? 0) + (donNoi.count ?? 0) > 0) {
      console.log('giữ cụm đã có dòng lệnh nối vào:', c.name)
      continue
    }
    const { error } = await db()
      .from('technical_product_clusters')
      .delete()
      .eq('id', String(c.id))
    if (error) throw new Error(error.message)
    xoaCum++
  }
  for (const c of b.clusters) {
    const { error } = await db()
      .from('technical_product_clusters')
      .update({ qty_per_product: num(c.qty_per_product) })
      .eq('id', String(c.id))
    if (error) throw new Error(error.message)
  }
  for (const p of b.sps) {
    const { error } = await db()
      .from('technical_products')
      .update({ bom_status: String(p.bom_status) } as never)
      .eq('id', String(p.id))
    if (error) throw new Error(error.message)
  }
  console.log(
    `Đã trả lại ${b.parts.length} dòng định mức cũ · xoá ${xoaCum} cụm do lần nạp tạo · trả SL cụm/SP và trạng thái định mức.`,
  )
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
