import {
  giaCongRepo,
  type DiemDayDu,
  type KhoanSo,
  type PhieuDau,
  type PhieuDong,
} from './gia-cong.repo'
import { kiemKhoanMoi, phamViLenh } from './lam-ngoai.service'
import { productionRepo } from './production.repo'
import {
  chanNgungDiem,
  chanPhieu,
  nhanLyDoTra,
  khoangNoiTiep,
  oDiemTheoDiem,
  soCua,
  soTheoPhuongAn,
  tinhTrang,
  vuotODiem,
  type SoPhuongAn,
  type TinhTrang,
} from '@/lib/gia-cong-so'
import { todayVn } from '@/lib/date-vn'
import type { PhamVi } from '@/lib/lam-ngoai'
import type { User } from '@/modules/core/users/users.repo'
import { canAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import type {
  DiemSuaInput,
  PhieuGiaCongInput,
  PhieuGiaCongSuaInput,
} from './gia-cong.schema'

/**
 * PHIẾU GIA CÔNG (B2, 0324 — bản vẽ https://claude.ai/artifact/CqEaovg9cit5uZL1ZyqpsR,
 * B2-1…B2-10 duyệt 18/12/2026). Một nhịp: lưu là vào sổ. Số luôn qua lib/gia-cong-so.
 *
 * Ai (B2-7, chủ dự án 18/12 "thống kê đảm nhận luôn"): Thống kê
 * (`production.outsource.record`) — và Kế hoạch / quản đốc / BGĐ
 * (`production.plan.manage`) — ghi, sửa phiếu, sửa / ngừng dùng điểm. Xoá phiếu:
 * người ghi + quản trị. Lệnh hoàn thành / huỷ: dòng của lệnh đó chỉ xem.
 */

const LENH_DONG = new Set(['completed', 'cancelled'])
const fmt = (x: number) => x.toLocaleString('vi-VN')
const canAll = (u: User) => u.role === 'admin'

async function coQuyen(user: User): Promise<boolean> {
  const [a, b] = await Promise.all([
    canAction(user, 'production.outsource.record'),
    canAction(user, 'production.plan.manage'),
  ])
  return a || b
}
async function canQuyen(user: User) {
  if (!(await coQuyen(user)))
    throw Forbidden('Thống kê hoặc quản lý sản xuất giữ quyền ghi gia công')
}

export type DongSo = KhoanSo & { so: SoPhuongAn; tinh_trang: TinhTrang }

export type SoGiaCongPayload = {
  today: string
  rows: DongSo[]
  can_edit: boolean
}

export type DiemPayload = DiemDayDu & {
  phuong_an_mo: number
  o_diem: number
  lan_nhan_cuoi: string | null
  lenh: string[]
  /** Câu chặn ngừng dùng (B2-10); null = ngừng được. */
  chan_ngung: string | null
}

export type PhieuChiTiet = {
  dau: PhieuDau
  lines: (PhieuDong & {
    plan: KhoanSo | null
    to_plan: KhoanSo | null
    /** Lệnh của dòng đã đóng → dòng chỉ xem. */
    dong: boolean
  })[]
  lich_su: Awaited<ReturnType<typeof giaCongRepo.listLog>>
  can_edit: boolean
  can_delete: boolean
  chi_xem: string | null
}

export type KetQuaGhi = {
  id: string
  doc_no: string
  /** Phương án vừa tự tạo (Q2 / B2-6). */
  tu_tao: number
  /** Vượt ở điểm — cảnh báo, không chặn (B2-4). */
  canh_bao: string[]
}

function tenKhoan(p: KhoanSo) {
  return `${p.product_code}${p.cluster_name ? ` · ${p.cluster_name}` : ''}`
}

async function lenhCuaKhoan(lsxId: string) {
  const lsx = await productionRepo.findById(lsxId)
  if (!lsx) throw BadRequest('Lệnh sản xuất không tồn tại')
  if (LENH_DONG.has(lsx.status))
    throw Conflict(`Lệnh ${lsx.code} đã đóng — không ghi thêm được`)
  return lsx
}

export type PhieuTomTat = Omit<PhieuDau, 'created_at'> & {
  so_dong: number
  /** Giao / đạt / A báo giao cộng các dòng (cùng đơn vị của từng phương án — chỉ để bày). */
  tong: number
  loi_ve: number
  /** Trả nguyên cộng các dòng (B3). */
  tra_nguyen: number
  lenh: string[]
  noi_dung: string
}

export const giaCongService = {
  /** Tab "Phiếu đã ghi": phiếu trong `ngay` ngày gần nhất (mặc định 92). */
  async phieuGanDay(ngay = 92): Promise<PhieuTomTat[]> {
    const d = new Date(`${todayVn()}T00:00:00Z`)
    d.setUTCDate(d.getUTCDate() - ngay)
    const docs = await giaCongRepo.listDocsSince(d.toISOString().slice(0, 10))
    const plans = await giaCongRepo.plansByIds([
      ...new Set(docs.flatMap((x) => x.lines.map((l) => l.plan_id))),
    ])
    const theoId = new Map(plans.map((p) => [p.id, p]))
    return docs.map(({ lines, created_at: _c, ...dau }) => {
      const ps = lines
        .map((l) => theoId.get(l.plan_id))
        .filter((p): p is (typeof plans)[number] => !!p)
      const ten = [...new Set(ps.map(tenKhoan))]
      return {
        ...dau,
        so_dong: lines.length,
        tong: lines.reduce(
          (a, l) => a + (dau.kind === 'chuyen' ? (l.signed_qty ?? l.qty) : l.qty),
          0,
        ),
        loi_ve: lines.reduce((a, l) => a + l.defect_qty, 0),
        tra_nguyen: lines.reduce((a, l) => a + l.returned_qty, 0),
        lenh: [...new Set(ps.map((p) => p.lsx_code))],
        noi_dung:
          ten.slice(0, 3).join(', ') + (ten.length > 3 ? ` +${ten.length - 3}` : ''),
      }
    })
  },

  /** Badge menu "Gia công ngoài" = số khoản Lâu chưa nhận — CÙNG `tinhTrang` với tab. */
  async demLau(): Promise<number> {
    const plans = await giaCongRepo.listOpenPlans()
    if (!plans.length) return 0
    const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(plans.map((p) => p.id)))
    const today = todayVn()
    return plans.filter((p) => tinhTrang(soCua(so, p.id), today) === 'lau').length
  },

  /** Mã SP + cụm của lệnh cho dòng "ngoài phương án" ở màn Ghi phiếu. */
  async phamVi(user: User, lsxId: string): Promise<PhamVi[]> {
    await canQuyen(user)
    return phamViLenh(lsxId)
  },

  /** Màn 1 — sổ gia công: mọi phương án mở kèm số và tình trạng. */
  async so(user: User): Promise<SoGiaCongPayload> {
    const [plans, quyen] = await Promise.all([giaCongRepo.listOpenPlans(), coQuyen(user)])
    const lines = await giaCongRepo.linesForPlans(plans.map((p) => p.id))
    const so = soTheoPhuongAn(lines)
    const today = todayVn()
    return {
      today,
      can_edit: quyen,
      rows: plans.map((p) => {
        const s = soCua(so, p.id)
        return { ...p, so: s, tinh_trang: tinhTrang(s, today) }
      }),
    }
  },

  /** Màn 5 — điểm gia công kèm hàng đang giữ (B2-10). */
  async diem(): Promise<DiemPayload[]> {
    const [diem, plans] = await Promise.all([
      giaCongRepo.listDiemAll(),
      giaCongRepo.listOpenPlans(),
    ])
    const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(plans.map((p) => p.id)))
    const oDiem = oDiemTheoDiem(plans, so)
    return diem.map((d) => {
      const mine = plans.filter((p) => p.supplier_id === d.id)
      const lenh = [...new Set(mine.map((p) => p.lsx_code))]
      let lanNhan: string | null = null
      for (const p of mine) {
        const l = soCua(so, p.id).lan_nhan_cuoi
        if (l && (!lanNhan || l > lanNhan)) lanNhan = l
      }
      const o = oDiem.get(d.id) ?? 0
      return {
        ...d,
        phuong_an_mo: mine.length,
        o_diem: o,
        lan_nhan_cuoi: lanNhan,
        lenh,
        chan_ngung: chanNgungDiem({ o_diem: o, phuong_an_mo: mine.length, lenh }),
      }
    })
  },

  /** Ghi một phiếu (Màn 2). */
  async ghi(user: User, v: PhieuGiaCongInput): Promise<KetQuaGhi> {
    await canQuyen(user)
    const today = todayVn()
    const move = v.kind === 'chuyen' ? (v.move_kind ?? null) : null
    const chan = chanPhieu(
      {
        kind: v.kind,
        move_kind: move,
        supplier_id: v.supplier_id,
        to_supplier_id: v.to_supplier_id ?? null,
        entry_date: v.entry_date,
        lines: v.lines.map((l) => ({
          qty: l.qty,
          defect_qty: l.defect_qty,
          returned_qty: v.kind === 'nhan' ? l.returned_qty : 0,
          return_reason: l.return_reason ?? null,
          signed_qty: l.signed_qty ?? null,
        })),
      },
      today,
    ).map((c) => c.cau)
    if (v.kind === 'chuyen' && !move)
      chan.push('Chọn kiểu chuyển: Làm xong hay Nguyên trạng')
    if (chan.length) throw BadRequest(chan.join(' · '))

    const diemIds = [v.supplier_id, v.to_supplier_id].filter((x): x is string => !!x)
    for (const id of diemIds) {
      const d = await giaCongRepo.findDiem(id)
      if (!d) throw BadRequest('Điểm gia công không tồn tại')
      if (!d.is_active)
        throw Conflict(`Điểm ${d.label} đã ngừng dùng — mở lại ở Điểm gia công`)
      if (!d.is_outsource) await giaCongRepo.updateDiem(id, { is_outsource: true })
    }

    // Chỉ dòng có số; dòng trống của lưới bỏ qua.
    const dong = v.lines.filter(
      (l) =>
        l.qty > 0 ||
        l.defect_qty > 0 ||
        (v.kind === 'nhan' && l.returned_qty > 0) ||
        (l.signed_qty ?? 0) > 0,
    )
    const daCo = await giaCongRepo.plansByIds(
      dong.flatMap((l) => [l.plan_id, l.to_plan_id]).filter((x): x is string => !!x),
    )
    const theoId = new Map(daCo.map((p) => [p.id, p]))
    const stages = (await productionRepo.listStages()).map((s) => ({ code: s.code }))
    let tuTao = 0

    const timHoacTao = async (k: {
      production_order_id: string
      product_code: string
      cluster_name: string | null
      stage_from: string
      stage_to: string
      supplier_id: string
    }): Promise<string> => {
      const co = await giaCongRepo.findOpenPlan(k)
      if (co) return co
      const loi = await kiemKhoanMoi(k.production_order_id, k)
      if (loi.length) throw BadRequest(loi.join(' · '))
      tuTao += 1
      return giaCongRepo.insertAutoPlan({ ...k, created_by: user.id })
    }

    const rows: Omit<PhieuDong, 'id'>[] = []
    for (const l of dong) {
      let planId = l.plan_id ?? null
      let lsxId: string
      let khoan: {
        product_code: string
        cluster_name: string | null
        stage_from: string
        stage_to: string
      }
      if (planId) {
        const p = theoId.get(planId)
        if (!p || p.status !== 'open')
          throw BadRequest('Có dòng trỏ phương án không còn mở — tải lại trang')
        if (p.supplier_id !== v.supplier_id)
          throw BadRequest(`${tenKhoan(p)} không phải phương án của điểm này`)
        if (LENH_DONG.has(p.lsx_status))
          throw Conflict(`Lệnh ${p.lsx_code} đã đóng — không ghi thêm được`)
        lsxId = p.production_order_id
        khoan = p
      } else {
        const m = l.moi!
        await lenhCuaKhoan(m.lsx_id)
        lsxId = m.lsx_id
        khoan = m
        planId = await timHoacTao({
          ...m,
          production_order_id: m.lsx_id,
          supplier_id: v.supplier_id,
        })
      }

      let toPlanId: string | null = null
      if (v.kind === 'chuyen') {
        if (l.to_plan_id) {
          const b = theoId.get(l.to_plan_id)
          if (!b || b.status !== 'open' || b.supplier_id !== v.to_supplier_id)
            throw BadRequest('Phương án của điểm đến không hợp lệ — chọn lại')
          if (
            b.production_order_id !== lsxId ||
            b.product_code !== khoan.product_code ||
            b.cluster_name !== khoan.cluster_name
          )
            throw BadRequest('Phương án điểm đến phải cùng lệnh, cùng mã và cùng cụm')
          toPlanId = b.id
        } else {
          const k = khoangNoiTiep(stages, khoan, move!)
          if (!k)
            throw BadRequest(
              `${khoan.product_code}: điểm đi đã làm tới công đoạn cuối — khai phương án cho điểm đến ở tab Làm ngoài`,
            )
          toPlanId = await timHoacTao({
            production_order_id: lsxId,
            product_code: khoan.product_code,
            cluster_name: khoan.cluster_name,
            ...k,
            supplier_id: v.to_supplier_id!,
          })
        }
      }

      rows.push({
        plan_id: planId,
        to_plan_id: toPlanId,
        production_order_id: lsxId,
        qty: l.qty,
        defect_qty: v.kind === 'nhan' ? l.defect_qty : 0,
        returned_qty: v.kind === 'nhan' ? l.returned_qty : 0,
        return_reason:
          v.kind === 'nhan' && l.returned_qty > 0 ? (l.return_reason ?? null) : null,
        signed_qty: v.kind === 'chuyen' ? (l.signed_qty ?? l.qty) : null,
        note: l.note || null,
      })
    }

    // Cảnh báo vượt tính TRƯỚC khi ghi (số hiện tại của phương án).
    const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(rows.map((r) => r.plan_id)))
    const canhBao: string[] = []
    if (v.kind !== 'giao') {
      const tenCua = new Map(daCo.map((p) => [p.id, tenKhoan(p)]))
      for (const r of rows) {
        const rut = r.qty + r.defect_qty + r.returned_qty
        const vuot = vuotODiem(soCua(so, r.plan_id).o_diem, rut)
        if (vuot > 0)
          canhBao.push(
            `${tenCua.get(r.plan_id) ?? 'Khoản mới'}: vượt ${fmt(vuot)} so với ở điểm`,
          )
      }
    }

    const doc_no = await giaCongRepo.nextDocNo()
    const id = await giaCongRepo.insertDoc({
      doc_no,
      kind: v.kind,
      move_kind: move,
      supplier_id: v.supplier_id,
      to_supplier_id: v.kind === 'chuyen' ? (v.to_supplier_id ?? null) : null,
      entry_date: v.entry_date,
      partner_name: v.partner_name || null,
      paper_no: v.paper_no || null,
      note: v.note || null,
      created_by: user.id,
    })
    try {
      await giaCongRepo.insertLines(rows, id)
    } catch (e) {
      await giaCongRepo.deleteDoc(id).catch(() => undefined)
      throw e
    }
    return { id, doc_no, tu_tao: tuTao, canh_bao: canhBao }
  },

  /** Màn 3 — trang phiếu, mở theo id hoặc số phiếu. */
  async chiTiet(user: User, idOrNo: string): Promise<PhieuChiTiet> {
    const dau = await giaCongRepo.findDoc(idOrNo)
    if (!dau) throw NotFound('Phiếu gia công không tồn tại')
    const [lines, lichSu, quyen] = await Promise.all([
      giaCongRepo.linesOfDoc(dau.id),
      giaCongRepo.listLog(dau.id),
      coQuyen(user),
    ])
    const plans = await giaCongRepo.plansByIds([
      ...new Set(
        lines.flatMap((l) => [l.plan_id, l.to_plan_id]).filter((x): x is string => !!x),
      ),
    ])
    const theoId = new Map(plans.map((p) => [p.id, p]))
    const out = lines.map((l) => {
      const plan = theoId.get(l.plan_id) ?? null
      return {
        ...l,
        plan,
        to_plan: l.to_plan_id ? (theoId.get(l.to_plan_id) ?? null) : null,
        dong: !!plan && LENH_DONG.has(plan.lsx_status),
      }
    })
    const dong = out.some((l) => l.dong)
    return {
      dau,
      lines: out,
      lich_su: lichSu,
      can_edit: quyen && !dong,
      can_delete: (canAll(user) || dau.created_by === user.id) && !dong,
      chi_xem: dong
        ? 'Lệnh của phiếu đã đóng — phiếu chỉ xem.'
        : quyen
          ? null
          : 'Thống kê hoặc quản lý sản xuất giữ quyền sửa phiếu gia công.',
    }
  },

  /** Sửa tại chỗ một lượt (Q9) + nhật ký. */
  async sua(
    user: User,
    id: string,
    v: PhieuGiaCongSuaInput,
  ): Promise<{ changes: string[] }> {
    const ct = await giaCongService.chiTiet(user, id)
    if (!ct.can_edit) throw Forbidden(ct.chi_xem ?? 'Không sửa được phiếu này')
    if (v.entry_date > todayVn()) throw BadRequest('Ngày ghi sau hôm nay')
    const d = ct.dau
    const changes: string[] = []
    const doi = (nhan: string, a: string | null, b: string | null) => {
      if ((a ?? '') !== (b ?? '')) changes.push(`${nhan}: ${a || '—'} → ${b || '—'}`)
    }
    doi('Ngày', d.entry_date, v.entry_date)
    doi('Người của điểm', d.partner_name, v.partner_name || null)
    doi('Số giấy', d.paper_no, v.paper_no || null)
    doi('Ghi chú', d.note, v.note || null)

    const giu = new Map(v.lines.map((l) => [l.id, l]))
    for (const l of v.lines)
      if (!ct.lines.some((x) => x.id === l.id))
        throw BadRequest('Dòng không thuộc phiếu này')
    const xoa: string[] = []
    const sua: { id: string; patch: Parameters<typeof giaCongRepo.updateLine>[1] }[] = []
    for (const l of ct.lines) {
      const ten = l.plan ? tenKhoan(l.plan) : 'dòng'
      const m = giu.get(l.id)
      if (!m) {
        xoa.push(l.id)
        changes.push(`Xoá dòng ${ten}`)
        continue
      }
      const signed = d.kind === 'chuyen' ? (m.signed_qty ?? m.qty) : null
      const defect = d.kind === 'nhan' ? m.defect_qty : 0
      const tra = d.kind === 'nhan' ? m.returned_qty : 0
      const lyDo = tra > 0 ? (m.return_reason ?? null) : null
      if (tra > 0 && !lyDo) throw BadRequest(`${ten}: có Trả nguyên thì chọn lý do trả`)
      if (!(m.qty > 0 || defect > 0 || tra > 0 || (signed ?? 0) > 0))
        throw BadRequest(`${ten}: dòng không còn số — xoá dòng thay vì để 0`)
      const nhanQty =
        d.kind === 'giao' ? 'Giao' : d.kind === 'nhan' ? 'Đạt' : 'A báo giao'
      const truoc: string[] = []
      if (l.qty !== m.qty) truoc.push(`${nhanQty} ${fmt(l.qty)} → ${fmt(m.qty)}`)
      if (l.defect_qty !== defect)
        truoc.push(`Lỗi về ${fmt(l.defect_qty)} → ${fmt(defect)}`)
      if (l.returned_qty !== tra)
        truoc.push(`Trả nguyên ${fmt(l.returned_qty)} → ${fmt(tra)}`)
      if ((l.return_reason ?? null) !== lyDo)
        truoc.push(
          `Lý do trả ${nhanLyDoTra(l.return_reason) || '—'} → ${nhanLyDoTra(lyDo) || '—'}`,
        )
      if ((l.signed_qty ?? null) !== signed)
        truoc.push(`B ký ${fmt(l.signed_qty ?? 0)} → ${fmt(signed ?? 0)}`)
      if ((l.note ?? '') !== (m.note ?? '')) truoc.push('ghi chú')
      if (truoc.length) {
        changes.push(`${ten}: ${truoc.join(', ')}`)
        sua.push({
          id: l.id,
          patch: {
            qty: m.qty,
            defect_qty: defect,
            returned_qty: tra,
            return_reason: lyDo,
            signed_qty: signed,
            note: m.note || null,
          },
        })
      }
    }
    if (!changes.length) throw BadRequest('Chưa đổi gì')

    await giaCongRepo.updateDoc(d.id, {
      entry_date: v.entry_date,
      partner_name: v.partner_name || null,
      paper_no: v.paper_no || null,
      note: v.note || null,
      updated_by: user.id,
    })
    for (const s of sua) await giaCongRepo.updateLine(s.id, s.patch)
    await giaCongRepo.deleteLines(xoa)
    await giaCongRepo.insertLog({
      doc_id: d.id,
      changes,
      reason: v.reason || null,
      actor_id: user.id,
    })
    return { changes }
  },

  async xoa(user: User, id: string): Promise<void> {
    const ct = await giaCongService.chiTiet(user, id)
    if (!ct.can_delete)
      throw Forbidden(
        ct.chi_xem && ct.lines.some((l) => l.dong)
          ? ct.chi_xem
          : 'Chỉ người ghi phiếu hoặc quản trị xoá được phiếu',
      )
    await giaCongRepo.deleteDoc(ct.dau.id)
  },

  /** Màn 5 — Thống kê sửa điểm. */
  async suaDiem(user: User, id: string, v: DiemSuaInput): Promise<void> {
    await canQuyen(user)
    const d = await giaCongRepo.findDiem(id)
    if (!d || !d.is_outsource) throw NotFound('Điểm gia công không tồn tại')
    await giaCongRepo.updateDiem(id, {
      short_name: v.short_name,
      ...(v.company_name ? { name: v.company_name } : {}),
      contact_name: v.contact_name || null,
      contact_phone: v.contact_phone || null,
      note: v.note || null,
      updated_by: user.id,
    })
  },

  /** Ngừng dùng / mở lại điểm (B2-10). */
  async trangThaiDiem(user: User, id: string, active: boolean): Promise<void> {
    await canQuyen(user)
    const d = await giaCongRepo.findDiem(id)
    if (!d || !d.is_outsource) throw NotFound('Điểm gia công không tồn tại')
    if (!active) {
      const chan = await giaCongService.chanNgungDiem(id)
      if (chan) throw Conflict(chan)
    }
    await giaCongRepo.updateDiem(id, {
      is_active: active,
      status: active ? 'active' : 'suspended',
      updated_by: user.id,
    })
  },

  /** Câu chặn ngừng dùng một điểm — dùng chung với Danh mục NCC của Cung ứng (B2-10). */
  async chanNgungDiem(supplierId: string): Promise<string | null> {
    const plans = await giaCongRepo.openPlansOfSupplier(supplierId)
    if (!plans.length) return null
    const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(plans.map((p) => p.id)))
    return chanNgungDiem({
      o_diem: oDiemTheoDiem(plans, so).get(supplierId) ?? 0,
      phuong_an_mo: plans.length,
      lenh: [...new Set(plans.map((p) => p.lsx_code))],
    })
  },
}
