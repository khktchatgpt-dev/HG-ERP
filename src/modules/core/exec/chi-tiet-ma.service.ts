import { db } from '@/server/db'
import { docHet } from '@/server/doc-het'
import { fileImageSrc } from '@/server/file-image'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { departmentsRepo } from '@/modules/core/departments/departments.repo'
import type { User } from '@/modules/core/users/users.repo'
import { productionRepo } from '@/modules/dept/production/production.repo'
import { napSoLenh } from '@/modules/dept/production/so-cong-doan-tong.service'
import { canEnterWorkspace } from '@/workspaces/access'
import { MATERIAL_KIND_OPTIONS } from '@/lib/bom-calc'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import type { HangDem } from '@/lib/dem-gop-dot'
import {
  boDu,
  chiaCum,
  NGAY_NHAP_BU,
  type BoDu,
  type CtmLanGhi,
  type CtmNhom,
} from '@/lib/gd-chi-tiet-ma'
import {
  dotGiao,
  kichThuoc,
  vatLieu,
  type DotGiao,
  type VatLieu,
} from '@/lib/gd-ho-so-ma'
import { soNgay } from '@/lib/gd-san-xuat'
import { vnTodayIso } from '@/lib/local-date'
import { quyCachChiTiet } from '@/lib/quy-cach-chi-tiet'
import { cotCuaLenh, gonTen } from './tien-do-lenh.service'

/**
 * CHI TIẾT MỘT MÃ của Giám đốc (`/exec/production/[id]/[ma]`) — tầng nạp. Đếm qua
 * `napSoLenh` nên cùng số với Tiến độ một lệnh. Chỉ đọc.
 */
export type ChiTietMa = {
  today: string
  lsx: { id: string; code: string }
  code: string
  ten: string
  /** Hồ sơ trong Thư viện sản phẩm; null = dòng lệnh chưa gắn hồ sơ. */
  ho_so: string | null
  /** Thông tin sản phẩm; null / rỗng = chưa khai. */
  tt: {
    anh: string | null
    khach: string | null
    /** Mã và tên trong hồ sơ, chỉ khi khác mã và tên của lệnh. */
    ho_so_ten: string | null
    kich_thuoc: string | null
    vat_lieu: VatLieu[]
    giao: DotGiao[]
    han: string | null
  }
  sl: number
  don_vi: string
  so_dong: number
  co_bang: number
  /** Số bộ của các đợt đã có bảng chi tiết — mẫu số của "đủ bộ". */
  sl_bang: number
  /** Công đoạn mã đi qua trong các cột đang bày của lệnh. */
  cot: { code: string; label: string; bo: BoDu; ghi_cuoi: string | null }[]
  chua_co_so: string[]
  nhom: CtmNhom[]
  ghi: CtmLanGhi[]
  /** Mọi mã của lệnh, theo thứ tự lệnh. */
  ma_khac: { code: string; ten: string }[]
  /** Được mở trang phiếu của Thống kê. */
  mo_phieu: boolean
}

/** Ngày Việt Nam của một mốc thời gian. */
const ngayVn = (ts: string) =>
  new Date(Date.parse(ts) + 7 * 3600_000).toISOString().slice(0, 10)

async function soPhieuCua(lsxId: string): Promise<Map<string, string>> {
  const rows = await docHet<{ id: string; doc_no: string }>((from, to) =>
    db()
      .from('production_entry_docs')
      .select('id, doc_no')
      .eq('production_order_id', lsxId)
      .order('id')
      .range(from, to),
  )
  return new Map(rows.map((r) => [r.id, r.doc_no]))
}

type DongTt = {
  qty: number
  ship_date: string | null
  image_file_id: string | null
  specs: unknown
  product: M<{
    code: string
    name: string
    image_file_id: string | null
    material: string | null
    frame_material: string | null
    base_material: string | null
    length_mm: number | null
    width_mm: number | null
    height_mm: number | null
  }>
}
type M<T> = T | T[] | null
const one = <T>(v: M<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

/** Các dòng của mã trong lệnh kèm hồ sơ sản phẩm. */
async function thongTinCua(lsxId: string, ma: string): Promise<DongTt[]> {
  const { data, error } = await db()
    .from('production_order_lines')
    .select(
      'qty, ship_date, image_file_id, specs, product:technical_products(code, name, image_file_id, material, frame_material, base_material, length_mm, width_mm, height_mm)',
    )
    .eq('production_order_id', lsxId)
    .eq('product_code', ma)
    .order('sort_order')
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as DongTt[]
}

export const chiTietMaService = {
  async load(user: User, lsxId: string, ma: string): Promise<ChiTietMa | null> {
    await assertAction(user, 'exec.tower.view')
    const [lenh, so, phieu, phong, mo_phieu, tho] = await Promise.all([
      productionRepo.findById(lsxId),
      napSoLenh([lsxId], true),
      soPhieuCua(lsxId),
      departmentsRepo.list(),
      canEnterWorkspace(user, 'production'),
      thongTinCua(lsxId, ma),
    ])
    if (!lenh) return null
    const moiDong = so.dongCua(lsxId)
    const dong = moiDong.filter((l) => l.product_code === ma)
    if (!dong.length) return null

    const { bay, sau } = cotCuaLenh(so.khoiLuong(moiDong))
    // Cụm suy ra của bảng chi tiết phẳng: Giám đốc đọc "Cả khung", không đọc tên kỹ thuật.
    const hang = so
      .hang(dong)
      .map((h) => (h.ten === DEFAULT_ASSEMBLY_NAME ? { ...h, ten: 'Cả khung' } : h))
    const cuaId = new Map(hang.flatMap((h) => h.ids.map((id) => [id, h] as const)))
    const tp = new Map(dong.flatMap((l) => l.comps.map((c) => [c.id, c] as const)))
    const tenPhong = new Map(phong.map((d) => [d.id, d.name]))

    // Số ghi trên chi tiết ở công đoạn đếm bằng cụm suy ra thì thuộc hàng cụm đó.
    const hangDem = (h: HangDem | undefined, cd: string) =>
      h?.cd[cd] ? h : hang.find((x) => x.level !== 'part' && x.cd[cd])
    const lanGhi = (
      id: string,
      compId: string,
      cd: string,
      them: Omit<CtmLanGhi, 'id' | 'cd' | 'khoa' | 'o' | 'ten' | 'don_vi'>,
    ): CtmLanGhi | null => {
      const c = tp.get(compId)
      if (!c) return null
      const h = cuaId.get(compId)
      return {
        id,
        cd,
        khoa: h?.khoa ?? compId,
        o: hangDem(h, cd)?.khoa ?? compId,
        ten: c.kind === 'part' && c.cluster ? `${c.name} (${c.cluster})` : c.name,
        don_vi: h?.unit ?? 'chi tiết',
        ...them,
      }
    }
    const ghi = [
      ...so.entries
        .map((e) => {
          const nhap = ngayVn(e.created_at)
          return {
            nhap: e.created_at,
            dong: lanGhi(e.id, e.component_id, e.stage, {
              ngay: e.entry_date,
              qty: Number(e.qty),
              loi: e.defect_qty,
              sua: e.rework_qty,
              to: tenPhong.get(e.team_department_id ?? '') ?? null,
              phieu: phieu.get(e.doc_id ?? '') ?? null,
              nhap_bu: soNgay(e.entry_date, nhap) >= NGAY_NHAP_BU ? nhap : null,
            }),
          }
        })
        .sort((a, b) => b.nhap.localeCompare(a.nhap))
        .map((x) => x.dong),
      ...(so.giaCong?.get(lsxId)?.dat_ngay ?? []).map((x, i) =>
        lanGhi(`gc-${i}`, x.component_id, x.stage, {
          ngay: x.ngay,
          qty: x.qty,
          loi: 0,
          sua: 0,
          to: 'Gia công',
          phieu: null,
          nhap_bu: null,
        }),
      ),
    ]
      .filter((x): x is CtmLanGhi => x !== null)
      .sort((a, b) => b.ngay.localeCompare(a.ngay))

    const slBang = dong
      .filter((l) => l.comps.length > 0)
      .reduce((a, l) => a + Number(l.qty), 0)
    const cot = bay.flatMap((s) => {
      const bo = boDu(hang, s.code, slBang)
      if (!bo) return []
      const cuoi = ghi.find((g) => g.cd === s.code && g.qty > 0)?.ngay ?? null
      return [{ code: s.code, label: s.label, bo, ghi_cuoi: cuoi }]
    })
    const quyCach = (h: HangDem) => {
      const c = tp.get(h.ids[0])
      if (!c) return null
      const vl = MATERIAL_KIND_OPTIONS.find((m) => m.code === c.material_type)?.label
      return quyCachChiTiet({ ...c, material_type: vl ?? c.material_type })
    }
    const hs = tho.map((t) => one(t.product)).find((p) => p) ?? null
    const anh = hs?.image_file_id ?? tho.find((t) => t.image_file_id)?.image_file_id
    const tenHs = [
      hs?.code !== ma && hs?.code,
      hs?.name !== dong[0].product_name && hs?.name,
    ]
    return {
      today: vnTodayIso(),
      tt: {
        anh: anh ? fileImageSrc(anh) : null,
        khach: lenh.customer_name || null,
        ho_so_ten: tenHs.filter(Boolean).join(' · ') || null,
        kich_thuoc: hs ? kichThuoc(hs) : null,
        vat_lieu: vatLieu(
          hs,
          tho.map((t) => t.specs),
        ),
        giao: dotGiao(tho),
        han: lenh.ship_date,
      },
      lsx: { id: lsxId, code: lenh.code },
      code: ma,
      ten: gonTen(dong[0].product_name),
      ho_so: dong.find((l) => l.product_id)?.product_id ?? null,
      sl: dong.reduce((a, l) => a + Number(l.qty), 0),
      don_vi: dong[0].unit?.trim() || 'cái',
      so_dong: dong.length,
      co_bang: dong.filter((l) => l.comps.length > 0).length,
      sl_bang: slBang,
      cot,
      chua_co_so: sau
        .filter((s) => hang.some((h) => (h.cd[s.code]?.needed ?? 0) > 0))
        .map((s) => s.label),
      nhom: chiaCum(hang, cot, quyCach),
      ghi,
      ma_khac: [
        ...new Map(moiDong.map((l) => [l.product_code, gonTen(l.product_name)] as const)),
      ].map(([code, ten]) => ({ code, ten })),
      mo_phieu,
    }
  },
}
