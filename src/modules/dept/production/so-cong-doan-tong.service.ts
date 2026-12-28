import { productionRepo } from './production.repo'
import { componentsRepo } from './components.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { jobsRepo } from './jobs.repo'
import { entriesRepo } from './entries.repo'
import { giaCongCacLenh } from './gia-cong-cac-lenh'
import { countingOf } from '@/lib/stage-config'
import { demHang, soGop } from '@/lib/dem-gop-dot'
import { khoiLuongOf, sortByUnit, type KlLineIn } from '@/lib/khoi-luong'
import { vnTodayIso } from '@/lib/local-date'
import type { TqLenh } from '@/lib/so-cong-doan-tong'

/**
 * SỔ CÔNG ĐOẠN · TẦNG TỔNG QUAN (bản vẽ 01/12/2026 GDwpPjrf…, artboard A).
 *
 * Mọi lệnh đang chạy / đã duyệt × mọi công đoạn: đã làm LŨY KẾ / cần theo đúng
 * đơn vị — `khoiLuongOf` (cùng hàm khối "Khối lượng theo công đoạn" của Hồ sơ
 * lệnh), nạp HÀNG LOẠT một lượt cho mọi lệnh (5 truy vấn, không N lần).
 */
export type SoCongDoanLenh = TqLenh & {
  /** Tổng dòng SP của lệnh (kể cả dòng chưa có bảng chi tiết). */
  n_dong: number
  /** Hạn xuất của lệnh. */
  han: string | null
  /** công đoạn → đã làm / cần cộng mọi đơn vị, chặn trần từng dòng — CHỈ để tính %. */
  ty_le: Record<string, { done: number; needed: number }>
}

export type SoCongDoanTongPayload = {
  today: string
  lenh: SoCongDoanLenh[]
  /** Mã công đoạn theo thứ tự danh mục. */
  thu_tu: string[]
  nhan: Record<string, string>
  /** Ngày sổ chính thức gần nhất của mọi lệnh bày (null = chưa có). */
  ghi_gan_nhat: string | null
}

/**
 * NẠP SỔ của nhiều lệnh một lượt: dòng SP, thành phần, lộ trình và số đã làm theo ô
 * (thành phần × công đoạn). Một chỗ nạp cho Sổ công đoạn và hai màn Theo dõi sản xuất
 * của Giám đốc, để ba màn không bao giờ ra ba số.
 */
export async function napSoLenh(ids: string[], giaCongThem = false) {
  const [stagesCat, lines, comps, jobs, entries, giaCong] = await Promise.all([
    productionRepo.listStages(),
    lsxLinesRepo.listLinesBulk(ids),
    componentsRepo.listByLsxBulk(ids),
    jobsRepo.listByLsxBulk(ids),
    entriesRepo.listByLsxBulk(ids),
    giaCongThem ? giaCongCacLenh(ids) : null,
  ])
  const counting = countingOf(stagesCat)
  const done = new Map<string, number>()
  let ghiGanNhat: string | null = null
  const ghiCuoi = new Map<string, string>()
  const cong = (lsxId: string, o: string, qty: number, ngay: string) => {
    done.set(o, (done.get(o) ?? 0) + qty)
    if (!(qty > 0)) return
    if (!ghiGanNhat || ngay > ghiGanNhat) ghiGanNhat = ngay
    const c = ghiCuoi.get(lsxId)
    if (!c || ngay > c) ghiCuoi.set(lsxId, ngay)
  }
  for (const e of entries)
    cong(
      e.production_order_id,
      `${e.component_id}|${e.stage}`,
      Number(e.qty),
      e.entry_date,
    )
  /** Chỉ sổ của tổ — để biết phần nào là gia công làm. */
  const doneTo = new Map(done)
  for (const [lsxId, gc] of giaCong ?? [])
    for (const x of gc.dat_ngay)
      cong(lsxId, `${x.component_id}|${x.stage}`, x.qty, x.ngay)
  const planned = new Map<string, string[]>()
  for (const j of [...jobs].sort((a, b) => a.seq - b.seq)) {
    const arr = planned.get(j.production_order_line_id) ?? []
    arr.push(j.stage)
    planned.set(j.production_order_line_id, arr)
  }

  /** Dòng của một lệnh, đúng khuôn `khoiLuongOf`. */
  const dongCua = (lsxId: string) =>
    lines
      .filter((l) => l.production_order_id === lsxId)
      .map((l) => ({
        id: l.id,
        product_id: l.product_id,
        product_code: l.product_code,
        product_name: l.name_vi ?? l.product_code,
        qty: l.qty,
        unit: l.unit,
        comps: comps.filter((c) => c.production_order_line_id === l.id),
      }))
  const khoiLuong = (ds: KlLineIn[], chiSoTo = false) =>
    khoiLuongOf(ds, planned, stagesCat, chiSoTo ? doneTo : done, [], counting)
  /** Từng cụm / chi tiết, gộp mọi đợt xuất của một mã (lib/dem-gop-dot). */
  const hang = (ds: KlLineIn[], chiSoTo = false) =>
    demHang(ds, planned, chiSoTo ? doneTo : done, counting)
  /** Như `hang` nhưng chỉ đếm sổ (tổ và gia công) ghi TỚI HẾT ngày này. */
  const hangDen = (ds: KlLineIn[], ngay: string) => {
    const m = new Map<string, number>()
    const them = (k: string, qty: number) => m.set(k, (m.get(k) ?? 0) + qty)
    for (const e of entries)
      if (e.entry_date <= ngay) them(`${e.component_id}|${e.stage}`, Number(e.qty))
    for (const [, gc] of giaCong ?? [])
      for (const x of gc.dat_ngay)
        if (x.ngay <= ngay) them(`${x.component_id}|${x.stage}`, x.qty)
    return demHang(ds, planned, m, counting)
  }
  return {
    stagesCat,
    hang,
    hangDen,
    entries,
    giaCong,
    dongCua,
    khoiLuong,
    ghiGanNhat,
    ghiCuoi,
  }
}

export const soCongDoanTongService = {
  /**
   * `giaCong`: cộng thêm số ĐẠT từ phiếu gia công vào "đã làm" và ngày sổ cuối (màn
   * Theo dõi sản xuất của Giám đốc). Bỏ trống = chỉ sổ của tổ, như Sổ công đoạn.
   */
  async load(opts: { giaCong?: boolean } = {}): Promise<SoCongDoanTongPayload> {
    const orders = await productionRepo.listActive()
    const ids = orders.map((o) => o.id)
    const so = await napSoLenh(ids, opts.giaCong)
    const { stagesCat, ghiCuoi } = so

    const lenh: SoCongDoanLenh[] = orders.map((o) => {
      const ls = so.dongCua(o.id)
      const kl = so.khoiLuong(ls)
      const hang = so.hang(ls)
      return {
        id: o.id,
        code: o.code,
        customer: o.customer_name ?? null,
        status: o.status,
        n_ma: new Set(ls.map((l) => l.product_code)).size,
        n_dong: ls.length,
        han: o.ship_date,
        ty_le: Object.fromEntries(
          kl.stages.map((s) => {
            const g = soGop(hang, s.code)
            return [
              s.code,
              {
                done: g.reduce((a, u) => a + u.xong, 0),
                needed: g.reduce((a, u) => a + u.needed, 0),
              },
            ]
          }),
        ),
        unshaped: kl.unshaped,
        ghi_cuoi: ghiCuoi.get(o.id) ?? null,
        o: Object.fromEntries(
          kl.stages
            .filter((s) => s.by_unit.some((u) => u.needed > 0 || u.done > 0))
            .map((s) => [s.code, sortByUnit(s.by_unit)]),
        ),
      }
    })

    return {
      today: vnTodayIso(),
      lenh,
      thu_tu: stagesCat.map((s) => s.code),
      nhan: Object.fromEntries(stagesCat.map((s) => [s.code, s.label])),
      ghi_gan_nhat: so.ghiGanNhat,
    }
  },
}
