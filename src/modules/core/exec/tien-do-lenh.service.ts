import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { giaCongRepo } from '@/modules/dept/production/gia-cong.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { napSoLenh } from '@/modules/dept/production/so-cong-doan-tong.service'
import { demDonTre, soNgay, vuongCua, type GdsxVuong } from '@/lib/gd-san-xuat'
import {
  gopGiaCong,
  tinhTrangMa,
  xepDon,
  type TdlDon,
  type TdlDongMa,
  type TdlGiaCong,
} from '@/lib/gd-tien-do-lenh'
import { soCua, soTheoPhuongAn } from '@/lib/gia-cong-so'
import { soGop, type HangDem, type SoGop } from '@/lib/dem-gop-dot'
import { anhCuaMa } from './anh-ma'
import { vnTodayIso } from '@/lib/local-date'
import type { khoiLuongOf } from '@/lib/khoi-luong'
import type { UnitTally } from '@/lib/line-stage-tally'

type KhoiLuong = ReturnType<typeof khoiLuongOf>

/**
 * TIẾN ĐỘ MỘT LỆNH của Giám đốc (`/exec/production/[id]`) — tầng nạp. Đếm qua
 * `napSoLenh`, cùng nguồn với danh sách và Sổ công đoạn. Chỉ đọc.
 */
export type TdlCongDoan = {
  code: string
  label: string
  /** Số theo đơn vị, đã gộp mọi đợt xuất. */
  so: SoGop[]
  ghi_cuoi: string | null
  /** Phần trăm số đã làm là do gia công; null = lệnh chưa có phiếu gia công. */
  gia_cong_pt: number | null
}

export type TienDoLenh = {
  today: string
  id: string
  code: string
  khach: string | null
  status: string
  han: string | null
  con: number | null
  ghi_cuoi: string | null
  so_dong: number
  co_bang: number
  vuong: GdsxVuong[]
  /** Công đoạn lệnh đi qua và đã có cột. */
  cot: TdlCongDoan[]
  /** Nhãn công đoạn lệnh đi qua mà chưa có dòng sổ nào. */
  chua_co_so: string[]
  ma: TdlDongMa[]
  /** Mã → ảnh sản phẩm. */
  anh: Record<string, string>
  don: TdlDon[]
  gia_cong: TdlGiaCong[]
}

type Ten = { name: string } | { name: string }[] | null
type Ma = { code: string } | { code: string }[] | null
const one = <T>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

/** Đơn mua của lệnh còn chờ hàng — kể cả đơn gộp mà lệnh này không đứng tên. */
async function donCuaLenh(lsxId: string): Promise<Omit<TdlDon, 'con'>[]> {
  const { data: gop, error } = await db()
    .from('supply_po_extra_lsx')
    .select('po_id')
    .eq('production_order_id', lsxId)
  if (error) throw new Error(error.message)
  const ids = (gop ?? []).map((g) => g.po_id as string)
  type Raw = {
    id: string
    code: string
    status: string
    expected_at: string | null
    production_order_id: string | null
    supplier: Ten
    lsx: Ma
    extra: { production_order_id: string; lsx: Ma }[] | null
  }
  const rows = await docHet<Raw>((from, to) => {
    const q = db()
      .from('supply_purchase_orders')
      .select(
        'id, code, status, expected_at, production_order_id, supplier:supply_suppliers(name), lsx:production_orders!supply_purchase_orders_production_order_id_fkey(code), extra:supply_po_extra_lsx(production_order_id, lsx:production_orders(code))',
      )
      .not('status', 'in', '(draft,received,cancelled)')
    return (
      ids.length
        ? q.or(`production_order_id.eq.${lsxId},id.in.(${ids.join(',')})`)
        : q.eq('production_order_id', lsxId)
    )
      .order('id')
      .range(from, to)
  })
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    ncc: one(r.supplier)?.name ?? '',
    status: r.status,
    hen: r.expected_at,
    chung: [
      ...(r.production_order_id && r.production_order_id !== lsxId
        ? [one(r.lsx)?.code]
        : []),
      ...(r.extra ?? [])
        .filter((x) => x.production_order_id !== lsxId)
        .map((x) => one(x.lsx)?.code),
    ].filter((c): c is string => !!c),
  }))
}

async function giaCongCua(lsxId: string, today: string, nhan: Map<string, string>) {
  const plans = await giaCongRepo.plansOfLsx(lsxId)
  if (!plans.length) return []
  const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(plans.map((p) => p.id)))
  const ten = (c: string) => nhan.get(c) ?? c
  return gopGiaCong(
    plans.map((p) => ({
      noi: p.supplier_name,
      cong_doan:
        p.stage_from === p.stage_to
          ? ten(p.stage_from)
          : `${ten(p.stage_from)} đến ${ten(p.stage_to)}`,
      cluster_name: p.cluster_name,
      so: soCua(so, p.id),
    })),
    today,
  )
}

/** Tên sản phẩm nhập từ Excel hay có xuống dòng. */
export const gonTen = (s: string) => s.replace(/\s*\n\s*/g, ', ').trim()

/**
 * Công đoạn đang bày của một lệnh: tới công đoạn xa nhất có sổ (chưa có sổ nào thì bày
 * các công đoạn đầu). Dùng chung với trang Chi tiết một mã để hai trang cùng bộ cột.
 */
export function cotCuaLenh(kl: KhoiLuong) {
  const lam = (s: KhoiLuong['stages'][number]) =>
    s.by_unit.reduce((a, x) => a + x.done, 0)
  const qua = kl.stages.filter((s) => s.needed > 0 || lam(s) > 0)
  const xa = qua.reduce((a, s, i) => (lam(s) > 0 ? i : a), 3)
  return { bay: qua.slice(0, Math.max(xa, 3) + 1), sau: qua.slice(Math.max(xa, 3) + 1) }
}

export const tienDoLenhService = {
  async load(user: User, lsxId: string): Promise<TienDoLenh | null> {
    await assertAction(user, 'exec.tower.view')
    const today = vnTodayIso()
    const [lenh, so, donTho, anh] = await Promise.all([
      productionRepo.findById(lsxId),
      napSoLenh([lsxId], true),
      donCuaLenh(lsxId),
      anhCuaMa([lsxId]),
    ])
    if (!lenh) return null
    const nhan = new Map(so.stagesCat.map((s) => [s.code, s.label]))
    const dong = so.dongCua(lsxId)
    const kl = so.khoiLuong(dong)
    const gc = so.giaCong?.get(lsxId)
    const hang = so.hang(dong)
    const chiTo: HangDem[] | null = gc?.dat.length ? so.hang(dong, true) : null

    // Ngày sổ gần nhất theo công đoạn và theo dòng SP (sổ tổ + phiếu gia công).
    const cuoiCd = new Map<string, string>()
    const cuoiDong = new Map<string, string>()
    const dongCuaTp = new Map(dong.flatMap((l) => l.comps.map((c) => [c.id, l.id])))
    const muon = (m: Map<string, string>, k: string | undefined, ngay: string) => {
      if (k && ngay > (m.get(k) ?? '')) m.set(k, ngay)
    }
    for (const e of [
      ...so.entries.map((x) => ({ ...x, ngay: x.entry_date, qty: Number(x.qty) })),
      ...(gc?.dat_ngay ?? []),
    ]) {
      if (!(e.qty > 0)) continue
      muon(cuoiCd, e.stage, e.ngay)
      muon(cuoiDong, dongCuaTp.get(e.component_id), e.ngay)
    }

    const tong = (u: UnitTally[]) => u.reduce((a, x) => a + x.done, 0)
    const { bay, sau } = cotCuaLenh(kl)
    const cot: TdlCongDoan[] = bay.map((s) => {
      const g = soGop(hang, s.code)
      const lam = tong(g)
      return {
        code: s.code,
        label: s.label,
        so: g,
        ghi_cuoi: cuoiCd.get(s.code) ?? null,
        gia_cong_pt:
          chiTo && lam > 0
            ? Math.round((100 * (lam - tong(soGop(chiTo, s.code)))) / lam)
            : null,
      }
    })

    // Một mã nằm ở nhiều dòng (đợt xuất) gộp thành một, giữ thứ tự xuất hiện.
    const theoMa = new Map<string, typeof dong>()
    for (const l of dong)
      theoMa.set(l.product_code, [...(theoMa.get(l.product_code) ?? []), l])
    const ma: TdlDongMa[] = [...theoMa].map(([code, ls]) => {
      const m = {
        code,
        ten: gonTen(ls[0].product_name),
        sl: ls.reduce((a, l) => a + Number(l.qty), 0),
        don_vi: ls[0].unit?.trim() || 'cái',
        so_dong: ls.length,
        co_bang: ls.filter((l) => l.comps.length > 0).length,
        ghi_cuoi: ls.reduce<string | null>((a, l) => {
          const c = cuoiDong.get(l.id)
          return c && (!a || c > a) ? c : a
        }, null),
      }
      const cua = hang.filter((h) => h.ma === code)
      return {
        ...m,
        cd: Object.fromEntries(cot.map((c) => [c.code, soGop(cua, c.code)])),
        tt: tinhTrangMa({ ...m, hang: cua }, cot),
      }
    })

    const don = xepDon(donTho, today)
    const tre =
      demDonTre(
        donTho.map((d) => ({
          id: d.id,
          status: d.status,
          expected_at: d.hen,
          lsx_ids: [lsxId],
        })),
        today,
      ).get(lsxId) ?? 0
    const ghiCuoi = so.ghiCuoi.get(lsxId) ?? null
    const coBang = dong.length - kl.unshaped
    const im = lenh.status === 'in_progress' && ghiCuoi ? soNgay(ghiCuoi, today) : null
    const dangMo = lenh.status === 'approved' || lenh.status === 'in_progress'
    return {
      today,
      id: lsxId,
      code: lenh.code,
      khach: lenh.customer_name ?? null,
      status: lenh.status,
      han: lenh.ship_date,
      con: lenh.ship_date ? soNgay(today, lenh.ship_date) : null,
      ghi_cuoi: ghiCuoi,
      so_dong: dong.length,
      co_bang: coBang,
      vuong: dangMo
        ? vuongCua(
            { co_bang: coBang, so_dong: dong.length, ghi_cuoi: ghiCuoi, don_tre: tre },
            im,
          )
        : [],
      cot,
      chua_co_so: sau.map((s) => s.label),
      ma,
      anh: Object.fromEntries(anh.get(lsxId) ?? []),
      don,
      gia_cong: await giaCongCua(lsxId, today, nhan),
    }
  },
}
