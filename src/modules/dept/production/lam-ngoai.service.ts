import { lamNgoaiRepo, type DiemGiaCong, type DonGiaCong } from './lam-ngoai.repo'
import { soCua, soTheoPhuongAn } from '@/lib/gia-cong-so'
import { giaCongRepo } from './gia-cong.repo'
import { lsxLinesRepo } from './lsx-lines.repo'
import { componentsRepo } from './components.repo'
import { productionRepo } from './production.repo'
import {
  chanPhuongAn,
  lenhDiNgoaiTron,
  phamViTuLenh,
  thamChieuDon,
  type ThamChieuDon,
  type PhamVi,
  type PhuongAn,
  type StageRef,
} from '@/lib/lam-ngoai'
import type { User } from '@/modules/core/users/users.repo'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import type {
  DiemGiaCongInput,
  LamNgoaiCreateInput,
  LamNgoaiUpdateInput,
} from './lam-ngoai.schema'

/**
 * PHƯƠNG ÁN LÀM NGOÀI trên lệnh (gia công ngoài B1, 0322). Ai khai / sửa (B1-2):
 * Kế hoạch SX (`production.plan.manage` — gồm quản đốc + admin) và Thống kê
 * (`production.outsource.record`). Lệnh hoàn thành / huỷ thì chỉ xem.
 * Luật khai là `chanPhuongAn` (lib) — CÙNG hàm màn dùng để bày câu chặn.
 */

const LENH_DONG = new Set(['completed', 'cancelled'])

export type LamNgoaiPayload = {
  plans: PhuongAn[]
  /** Danh mục công đoạn (đủ, theo thứ tự) — lệnh chưa có bảng chi tiết vẫn chọn được khoảng. */
  stages: StageRef[]
  diem: DiemGiaCong[]
  don: DonGiaCong[]
  can_edit: boolean
  /** Lý do chỉ xem (lệnh đóng / thiếu quyền); null khi sửa được. */
  chi_xem: string | null
  /** Số theo phiếu gia công mỗi phương án (B2 bước 3a) — cùng lib/gia-cong-so với Sổ gia công. */
  /** `chuyen_di` gồm cả thiếu khi chuyển (báo − ký) để Giao − Đạt − Lỗi − Trả nguyên − Chuyển = Ở điểm. */
  so: Record<
    string,
    {
      giao: number
      dat: number
      loi_ve: number
      tra_nguyen: number
      chuyen_di: number
      o_diem: number
    }
  >
  /** Phương án nhận hàng chuyển thẳng từ điểm khác: id → tên điểm đi ("nhận từ A"). */
  nhan_tu: Record<string, string[]>
}

/** Số phiếu của các phương án một lệnh. Đọc hỏng → rỗng (tab vẫn bày phương án). */
async function soCuaLenh(
  lsxId: string,
): Promise<Pick<LamNgoaiPayload, 'so' | 'nhan_tu'>> {
  try {
    const tatCa = await giaCongRepo.plansOfLsx(lsxId)
    if (!tatCa.length) return { so: {}, nhan_tu: {} }
    const lines = await giaCongRepo.linesForPlans(tatCa.map((p) => p.id))
    const so = soTheoPhuongAn(lines)
    const ten = new Map(tatCa.map((p) => [p.id, p.supplier_name]))
    const nhanTu: Record<string, string[]> = {}
    for (const l of lines) {
      if (l.kind !== 'chuyen' || !l.to_plan_id) continue
      const a = ten.get(l.plan_id)
      if (!a) continue
      const ds = (nhanTu[l.to_plan_id] ??= [])
      if (!ds.includes(a)) ds.push(a)
    }
    return {
      so: Object.fromEntries(
        tatCa.map((p) => {
          const x = soCua(so, p.id)
          return [
            p.id,
            {
              giao: x.giao,
              dat: x.dat,
              loi_ve: x.loi_ve,
              tra_nguyen: x.tra_nguyen,
              chuyen_di: x.chuyen_di + x.thieu_chuyen,
              o_diem: x.o_diem,
            },
          ]
        }),
      ),
      nhan_tu: nhanTu,
    }
  } catch (e) {
    console.error('soCuaLenh', lsxId, e)
    return { so: {}, nhan_tu: {} }
  }
}

async function coQuyen(user: User): Promise<boolean> {
  const [a, b] = await Promise.all([
    canAction(user, 'production.plan.manage'),
    canAction(user, 'production.outsource.record'),
  ])
  return a || b
}

async function boiCanh(lsxId: string): Promise<{ stages: StageRef[]; phamVi: PhamVi[] }> {
  const [lines, comps, stages] = await Promise.all([
    lsxLinesRepo.listLinesBulk([lsxId]),
    componentsRepo.listByLsx(lsxId),
    productionRepo.listStages(),
  ])
  const cumCuaDong = new Map<
    string,
    { tier: string; name: string; qty_per_unit: number }[]
  >()
  for (const c of comps) {
    if (c.kind !== 'assembly') continue
    const arr = cumCuaDong.get(c.production_order_line_id) ?? []
    arr.push({ tier: 'cluster', name: c.name, qty_per_unit: Number(c.qty_per_unit) || 1 })
    cumCuaDong.set(c.production_order_line_id, arr)
  }
  return {
    stages: stages.map((s) => ({ code: s.code, label: s.label })),
    phamVi: phamViTuLenh(
      lines.map((l) => ({
        product_code: l.product_code ?? '',
        product_name: l.name_vi ?? l.product_code ?? '',
        unit: l.unit ?? '',
        qty: Number(l.qty) || 0,
        rows: cumCuaDong.get(l.id) ?? [],
      })),
    ),
  }
}

async function lenhMo(user: User, lsxId: string) {
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) throw NotFound('Lệnh sản xuất không tồn tại')
  if (!(await coQuyen(user)))
    throw Forbidden('Chỉ Kế hoạch SX, Thống kê hoặc quản lý sản xuất khai được phương án')
  if (LENH_DONG.has(lsx.status)) throw Conflict('Lệnh đã đóng — phương án chỉ xem')
  return lsx
}

async function kiemDiemVaDon(lsxId: string, supplierId: string, poId: string | null) {
  const diem = await lamNgoaiRepo.findDiem(supplierId)
  if (!diem) throw BadRequest('Điểm gia công không tồn tại')
  if (!diem.is_outsource) await lamNgoaiRepo.markOutsource(supplierId)
  if (poId) {
    const don = await lamNgoaiRepo.listDonCuaLenh(lsxId)
    if (!don.some((d) => d.id === poId))
      throw BadRequest('Đơn gia công phải là đơn mẫu Gia công của chính lệnh này')
  }
}

/** Phương án đã có phiếu gia công (B2) thì không đổi điểm / khoảng, không xoá (Q10). */
async function coPhieu(planId: string): Promise<boolean> {
  return (await giaCongRepo.linesForPlans([planId])).length > 0
}

export const lamNgoaiService = {
  /**
   * Lệnh đi ngoài TRỌN trong tập (B1-6). `lines` truyền vào khi chỗ gọi đã có sẵn dòng
   * lệnh (đỡ một lượt đọc). Đọc hỏng thì coi như không lệnh nào — màn kế hoạch quay
   * về đòi như cũ, không sập.
   */
  async lenhDiNgoaiTron(
    lsxIds: string[],
    lines?: { production_order_id: string; product_code: string | null; qty: number }[],
  ): Promise<Set<string>> {
    if (!lsxIds.length) return new Set()
    try {
      const plans = await lamNgoaiRepo.listOpen(lsxIds)
      if (!plans.length) return new Set()
      const ls = lines ?? (await lsxLinesRepo.listLinesBulk(lsxIds))
      return lenhDiNgoaiTron(plans, ls)
    } catch (e) {
      console.error('lenhDiNgoaiTron', e)
      return new Set()
    }
  },

  async forLsx(user: User, lsxId: string, lsxStatus: string): Promise<LamNgoaiPayload> {
    const [plans, diem, don, quyen, stages, soPhieu] = await Promise.all([
      lamNgoaiRepo.listOpen([lsxId]),
      lamNgoaiRepo.listDiem(),
      lamNgoaiRepo.listDonCuaLenh(lsxId),
      coQuyen(user),
      productionRepo.listStages(),
      soCuaLenh(lsxId),
    ])
    const dong = LENH_DONG.has(lsxStatus)
    return {
      plans,
      stages: stages.map((s) => ({ code: s.code, label: s.label })),
      diem,
      don,
      can_edit: quyen && !dong,
      chi_xem: dong
        ? 'Lệnh đã đóng — phương án chỉ xem. Mở lại lệnh ở Lệnh SX nếu còn hàng ở điểm.'
        : quyen
          ? null
          : 'Chỉ Kế hoạch SX, Thống kê hoặc quản lý sản xuất khai được phương án.',
      ...soPhieu,
    }
  },

  async create(user: User, v: LamNgoaiCreateInput): Promise<{ n: number }> {
    await lenhMo(user, v.lsx_id)
    const [ctx, plans] = await Promise.all([
      boiCanh(v.lsx_id),
      lamNgoaiRepo.listOpen([v.lsx_id]),
    ])
    const qty = v.qty ?? null
    const chan = chanPhuongAn({ ...v, qty }, { ...ctx, plans })
    if (chan.length) throw BadRequest(chan.join(' · '))
    await kiemDiemVaDon(v.lsx_id, v.supplier_id, v.po_id ?? null)
    const n = await lamNgoaiRepo.insertMany(
      (v.cluster_names ?? [null]).map((cluster_name) => ({
        production_order_id: v.lsx_id,
        product_code: v.product_code,
        cluster_name,
        stage_from: v.stage_from,
        stage_to: v.stage_to,
        supplier_id: v.supplier_id,
        qty,
        due_date: v.due_date ?? null,
        po_id: v.po_id ?? null,
        note: v.note || null,
        created_by: user.id,
        updated_by: user.id,
      })),
    )
    return { n }
  },

  async update(user: User, id: string, v: LamNgoaiUpdateInput): Promise<void> {
    const cur = await lamNgoaiRepo.findById(id)
    if (!cur || cur.status !== 'open') throw NotFound('Phương án không tồn tại')
    await lenhMo(user, cur.production_order_id)
    const [ctx, plans] = await Promise.all([
      boiCanh(cur.production_order_id),
      lamNgoaiRepo.listOpen([cur.production_order_id]),
    ])
    const qty = v.qty ?? null
    const chan = chanPhuongAn(
      {
        product_code: cur.product_code,
        cluster_names: cur.cluster_name == null ? null : [cur.cluster_name],
        stage_from: v.stage_from,
        stage_to: v.stage_to,
        supplier_id: v.supplier_id,
        qty,
      },
      { ...ctx, plans: plans.filter((p) => p.id !== id) },
    )
    if (chan.length) throw BadRequest(chan.join(' · '))
    const doiKhoan =
      v.supplier_id !== cur.supplier_id ||
      v.stage_from !== cur.stage_from ||
      v.stage_to !== cur.stage_to
    if (doiKhoan && (await coPhieu(id)))
      throw Conflict(
        'Đã có phiếu gia công cho phương án này — đổi điểm hoặc khoảng công đoạn thì ghi phiếu Chuyển điểm (nguyên trạng) rồi khai phương án mới. SL, hạn, đơn, ghi chú vẫn sửa được.',
      )
    await kiemDiemVaDon(cur.production_order_id, v.supplier_id, v.po_id ?? null)
    await lamNgoaiRepo.update(id, {
      stage_from: v.stage_from,
      stage_to: v.stage_to,
      supplier_id: v.supplier_id,
      qty,
      due_date: v.due_date ?? null,
      po_id: v.po_id ?? null,
      note: v.note || null,
      updated_by: user.id,
    })
  },

  /**
   * Bỏ phương án: xoá hẳn khi chưa có phiếu gia công; đã có phiếu thì chặn (Q10).
   */
  async remove(user: User, id: string): Promise<void> {
    const cur = await lamNgoaiRepo.findById(id)
    if (!cur || cur.status !== 'open') throw NotFound('Phương án không tồn tại')
    await lenhMo(user, cur.production_order_id)
    if (await coPhieu(id))
      throw Conflict(
        'Đã có phiếu gia công cho phương án này — không bỏ được. Nhận hết hoặc chuyển sang điểm khác trước.',
      )
    await lamNgoaiRepo.remove(id)
  },

  /** Dòng tham chiếu phương án trên trang đơn gia công (Màn 4). Hỏng thì trống. */
  async theoDon(poId: string): Promise<ThamChieuDon[]> {
    try {
      return thamChieuDon(await lamNgoaiRepo.listByPo(poId))
    } catch (e) {
      console.error('lam-ngoai theoDon', e)
      return []
    }
  },

  /** Thêm điểm gia công tại chỗ: trùng tên thì dùng lại NCC đó (gắn nhãn), không tạo đôi. */
  async addDiem(
    user: User,
    v: DiemGiaCongInput,
  ): Promise<{ id: string; reused: boolean }> {
    if (!(await coQuyen(user)))
      throw Forbidden('Chỉ Kế hoạch SX, Thống kê hoặc quản lý sản xuất thêm được điểm')
    const ten = v.company_name?.trim() || v.short_name
    const trung =
      (await lamNgoaiRepo.findDiemByName(v.short_name)) ??
      (v.company_name ? await lamNgoaiRepo.findDiemByName(v.company_name) : null)
    if (trung) {
      await lamNgoaiRepo.markOutsource(trung.id)
      return { id: trung.id, reused: true }
    }
    const id = await lamNgoaiRepo.insertDiem({
      name: ten,
      short_name: v.short_name,
      contact_name: v.contact_name || null,
      contact_phone: v.contact_phone || null,
      note: v.stage_label ? `Gia công: ${v.stage_label}` : 'Điểm gia công',
      created_by: user.id,
    })
    return { id, reused: false }
  },
}

/**
 * Kiểm một khoản MỚI do lượt ghi phiếu tự tạo phương án (Q2, B2): cùng luật khai tay
 * (`chanPhuongAn`), bỏ câu "đã có phương án" vì chỗ gọi đã tìm phương án trùng trước.
 */
export async function kiemKhoanMoi(
  lsxId: string,
  k: {
    product_code: string
    cluster_name: string | null
    stage_from: string
    stage_to: string
  },
): Promise<string[]> {
  const ctx = await boiCanh(lsxId)
  return chanPhuongAn(
    {
      product_code: k.product_code,
      cluster_names: k.cluster_name == null ? null : [k.cluster_name],
      stage_from: k.stage_from,
      stage_to: k.stage_to,
      supplier_id: 'tu-tao',
      qty: null,
    },
    { ...ctx, plans: [] },
  )
}

/** Mã SP + cụm của một lệnh — ô "dòng ngoài phương án" ở màn Ghi phiếu gia công (B2). */
export async function phamViLenh(lsxId: string): Promise<PhamVi[]> {
  return (await boiCanh(lsxId)).phamVi
}
