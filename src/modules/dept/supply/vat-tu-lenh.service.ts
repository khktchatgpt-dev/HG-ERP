import { xuatTruoc, type NplLenh } from '@/lib/npl-theo-lenh'
import {
  dongCuaLenh,
  tinhVatTuLenh,
  VTL_LOC_LABEL,
  type VtlDongDon,
  type VtlDongRaw,
  type VtlGhiLenh,
  type VtlKetQua,
  type VtlMat,
  type VtlNeed,
  type VtlSp,
} from '@/lib/vat-tu-theo-lenh'
import {
  bangKeLo,
  chanLechDonVi,
  loaiHoSoCo,
  nhuCauTuHoSo,
  theoTenNhomBangKe,
  type HoSoPart,
} from '@/lib/vat-tu-lenh-ho-so'
import type { LichSuDong } from '@/lib/bang-ke-mua-sua'
import type { ToiHenLai } from '@/lib/hen-lai-don'
import { canAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import {
  chuLocVeXuat,
  chuLocXuat,
  kqXuatTheoMua,
  ngoaiXuatVtl,
  toVeXuatVtl,
  toXuatVtl,
  yeuCauXuat,
  type ThamSoXuat,
} from '@/lib/vat-tu-xuat'
import { bangKeMuaRepo } from './bang-ke-mua.repo'
import { bangKeMuaService } from './bang-ke-mua.service'
import { nplTheoLenhRepo } from './npl-theo-lenh.repo'
import type { VatTuLenhExcel } from './vat-tu-lenh-excel'
import { vatTuLenhGhiRepo } from './vat-tu-lenh-ghi.repo'
import { vatTuLenhRepo, type VtlLenhRaw } from './vat-tu-lenh.repo'

/**
 * VẬT TƯ THEO LỆNH × SẢN PHẨM (B2, 22/12/2026) — ghép bảng kê mua của các sản
 * phẩm trong MỘT lệnh với đơn mua, hàng về, tồn kho. File này chỉ ĐỌC; phần sửa bảng
 * kê (gắn mã, đã rà) ở `bang-ke-mua.service`.
 *
 * Đơn lấy vào: đơn có lệnh chính là lệnh này + đơn của lệnh khác có dòng CHIA
 * sang lệnh này — đúng tập và đúng luật chia của màn NPL theo lệnh. Đơn gộp mà
 * dòng chưa chia thì tính hết vào lệnh chính của đơn (Q4 của NPL), nên đơn có
 * lệnh này "đi kèm" không góp gì cho tới khi người mua chia dòng.
 *
 * SỐ CẦN TỪ HỒ SƠ (24/12/2026): trang Theo dõi gọi với `tuHoSo` — mỗi (sản phẩm ×
 * loại vật tư) lấy MỘT nguồn: loại nào bảng kê mua của sản phẩm đang có dòng thì lấy
 * bảng kê, loại còn lại lấy định mức hồ sơ sản phẩm (mọi loại vật tư mua, trừ khung và
 * gỗ — `lib/vat-tu-lenh-ho-so`). Trang Bảng kê mua KHÔNG bật: dòng dựng từ hồ sơ
 * không nằm trong DB, không rà và không sửa được.
 */

export type VtlLenh = {
  id: string
  code: string
  ship_date: string | null
  status: string
}

/**
 * Một lệnh trong ô chọn: có bảng kê mua hay chưa; chưa có thì `coHoSo` nói hồ sơ sản
 * phẩm của lệnh có định mức vật tư mua để lấy số cần hay không.
 */
export type VtlLenhChon = VtlLenh & { coBangKe: boolean; coHoSo: boolean }

export type VtlData = {
  lenh: VtlLenh
  /** Mọi lệnh đang chạy + lệnh có bảng kê — cho ô chọn lệnh. */
  dsLenh: VtlLenhChon[]
  /** Mọi sản phẩm của lệnh (có hồ sơ SP), kể cả sản phẩm chưa có bảng kê. */
  sps: VtlSp[]
  /** Số dòng lệnh không gắn hồ sơ sản phẩm — không thể có bảng kê. */
  dongKhongSp: number
  kq: VtlKetQua
  /** Lịch sử sửa theo id dòng bảng kê (mới trước); null = không đọc được nhật ký. */
  lichSu: Record<string, LichSuDong[]> | null
}

const DANG_CHAY = new Set(['approved', 'in_progress'])

/** Lệnh có bảng kê: đang chạy trước, rồi lệnh xuất trước. Bỏ lệnh đã huỷ. */
async function dsLenhCoBangKe(): Promise<VtlLenh[]> {
  const spIds = await vatTuLenhRepo.spCoBangKe()
  if (spIds.length === 0) return []
  const cap = await vatTuLenhRepo.lenhCuaSp(spIds)
  const ids = [...new Set(cap.map((c) => c.production_order_id))]
  const lenh = (await vatTuLenhRepo.lenhTheoId(ids)).filter(
    (l) => l.status !== 'cancelled',
  )
  const chay = (l: VtlLenhRaw) => (DANG_CHAY.has(l.status) ? 0 : 1)
  return lenh.sort((a, b) => chay(a) - chay(b) || xuatTruoc(a, b))
}

/** Trong các lệnh này, lệnh nào có sản phẩm mà hồ sơ đã có định mức vật tư mua. */
async function lenhCoDinhMucMua(lenhIds: string[]): Promise<Set<string>> {
  const cap = await vatTuLenhRepo.spCuaLenh(lenhIds)
  const coDm = await vatTuLenhRepo.spCoDinhMucMua([
    ...new Set(cap.map((c) => c.product_id)),
  ])
  return new Set(
    cap.filter((c) => coDm.has(c.product_id)).map((c) => c.production_order_id),
  )
}

/**
 * Ô chọn lệnh (23/12/2026 — chủ dự án: "chỉ thấy 1 lsx nhưng thực tế có rất nhiều
 * lệnh"): lệnh có bảng kê mua đứng trước, rồi lệnh lấy được số cần từ định mức hồ sơ
 * sản phẩm (24/12), cuối cùng là lệnh chưa có số cần — mỗi nhóm xuất trước đứng trước.
 * Lệnh chưa có số cần vẫn mở được: bày số đặt, số về.
 */
export async function dsLenhChon(): Promise<VtlLenhChon[]> {
  const [co, chay] = await Promise.all([dsLenhCoBangKe(), vatTuLenhRepo.lenhDangChay()])
  const daCo = new Set(co.map((l) => l.id))
  const con = chay.filter((l) => !daCo.has(l.id)).sort(xuatTruoc)
  const hs = await lenhCoDinhMucMua(con.map((l) => l.id))
  return [
    ...co.map((l) => ({ ...l, coBangKe: true, coHoSo: false })),
    ...con
      .filter((l) => hs.has(l.id))
      .map((l) => ({ ...l, coBangKe: false, coHoSo: true })),
    ...con
      .filter((l) => !hs.has(l.id))
      .map((l) => ({ ...l, coBangKe: false, coHoSo: false })),
  ]
}

async function sanPhamCuaLenh(
  lsxId: string,
): Promise<{ sps: VtlSp[]; dongKhongSp: number; xacNhan: Set<string> }> {
  const dong = await vatTuLenhRepo.dongLenh(lsxId)
  const coSp = dong.filter((d) => d.product_id)
  // Mã trên dòng lệnh thường là mã của KHÁCH (2722875); mã HG (CH0254HG-IR) nằm ở
  // hồ sơ sản phẩm — nên luôn hỏi hồ sơ, không chỉ khi dòng thiếu tên.
  const ten = await vatTuLenhRepo.tenSp([...new Set(coSp.map((d) => d.product_id!))])
  const map = new Map<string, VtlSp>()
  for (const d of coSp) {
    const id = d.product_id!
    const cu = map.get(id)
    if (cu) {
      cu.sl += d.qty
      continue
    }
    const hs = ten.get(id)
    const code = hs?.code || d.product_code || ''
    const maKhach = d.customer_item_code || d.product_code || null
    map.set(id, {
      id,
      code,
      ten: d.name_vi || hs?.name || code,
      sl: d.qty,
      maKhach: maKhach && maKhach !== code ? maKhach : null,
      dvt: d.unit,
    })
  }
  return {
    sps: [...map.values()],
    dongKhongSp: dong.length - coSp.length,
    xacNhan: new Set([...ten].filter(([, hs]) => hs.xacNhan).map(([id]) => id)),
  }
}

async function donCuaLenh(
  lsx: VtlLenh,
): Promise<{ dongDon: VtlDongDon[]; mats: VtlMat[] }> {
  const [phans, donChinh] = await Promise.all([
    nplTheoLenhRepo.phanChia(),
    vatTuLenhRepo.donCuaLenh(lsx.id),
  ])
  const dongChia = [
    ...new Set(
      phans.filter((p) => p.production_order_id === lsx.id).map((p) => p.line_id),
    ),
  ]
  const coRoi = new Set(donChinh.map((d) => d.id))
  const them = (await nplTheoLenhRepo.donCuaDong(dongChia)).filter((id) => !coRoi.has(id))
  const dons = [...donChinh, ...(await vatTuLenhRepo.donTheoId(them))]
  const poIds = dons.map((d) => d.id)
  // Ba thứ không cần nhau: dòng đơn, số đã về, tên người phụ trách đơn ("người mua").
  const [dongRaw, daVe, tenNguoi] = await Promise.all([
    vatTuLenhRepo.dongCuaDon(poIds),
    nplTheoLenhRepo.daVe(poIds),
    bangKeMuaRepo.tenNguoi([
      ...new Set(dons.map((d) => d.nguoi_id).filter((x): x is string => !!x)),
    ]),
  ])
  for (const d of dons) d.nguoi = d.nguoi_id ? tenNguoi.get(d.nguoi_id) || null : null
  const dongIds = new Set(dongRaw.map((d) => d.id))
  const phanCuaDon = phans.filter((p) => dongIds.has(p.line_id))
  const lenhById = new Map<string, NplLenh>([
    [lsx.id, { id: lsx.id, code: lsx.code, ship_date: lsx.ship_date }],
  ])
  const thieu = [
    ...new Set([
      ...phanCuaDon.map((p) => p.production_order_id),
      ...dons.map((d) => d.production_order_id).filter((x): x is string => !!x),
    ]),
  ].filter((id) => !lenhById.has(id))
  for (const l of await nplTheoLenhRepo.lenhTheoId(thieu)) lenhById.set(l.id, l)

  const dongs: VtlDongRaw[] = dongRaw.map((d) => {
    const s = daVe.get(d.id)
    return { ...d, received: s?.received ?? 0, closed: s?.closed ?? false }
  })
  const mats = new Map<string, VtlMat>()
  for (const d of dongRaw) {
    if (d.material_id && d.ma && !mats.has(d.material_id))
      mats.set(d.material_id, {
        id: d.material_id,
        code: d.ma,
        name: d.ten,
        unit: d.dvt,
        nhom: d.nhom,
      })
  }
  return {
    dongDon: dongCuaLenh({
      lsx: lenhById.get(lsx.id)!,
      lenhById,
      dons,
      dongs,
      phans: phanCuaDon,
    }),
    mats: [...mats.values()],
  }
}

/**
 * Trả null khi lệnh không tồn tại hoặc đã huỷ. `tuHoSo`: loại vật tư nào bảng kê mua
 * của sản phẩm chưa có dòng thì lấy số cần từ định mức hồ sơ (chỉ trang Theo dõi bật).
 */
export async function loadVatTuLenh(
  lsxId: string,
  opt: { tuHoSo?: boolean } = {},
): Promise<VtlData | null> {
  // Danh sách lệnh cho ô chọn không cần cho phép tính — chạy song song, lấy ở cuối.
  const dsLenhP = dsLenhChon()
  // Ghi chú + dấu "không phải đặt" của lệnh (0332) cũng không cần gì khác — chạy song song.
  const ghiLenhP = ghiCuaLenh(lsxId)
  const lenh = (await vatTuLenhRepo.lenhTheoId([lsxId]))[0]
  if (!lenh || lenh.status === 'cancelled') return null

  // Hai chuỗi không cần nhau: bảng kê theo sản phẩm, và đơn mua của lệnh.
  const [bangKe, don] = await Promise.all([
    (async () => {
      const { sps, dongKhongSp, xacNhan } = await sanPhamCuaLenh(lsxId)
      const spIds = sps.map((s) => s.id)
      const thuTu = new Map(sps.map((s, i) => [s.id, i]))
      const theoThuTu = (a: VtlNeed, b: VtlNeed) =>
        (thuTu.get(a.product_id) ?? 0) - (thuTu.get(b.product_id) ?? 0) ||
        a.sort_order - b.sort_order
      // Bảng kê mua và định mức hồ sơ không cần nhau — hỏi song song.
      const [needsRaw, parts, loaiNhe] = await Promise.all([
        vatTuLenhRepo.needs(spIds),
        opt.tuHoSo ? vatTuLenhRepo.hoSoParts(spIds) : Promise.resolve<HoSoPart[]>([]),
        // Trang Bảng kê mua không dựng dòng từ hồ sơ, chỉ cần biết hồ sơ có loại nào.
        opt.tuHoSo ? Promise.resolve([]) : vatTuLenhRepo.hoSoLoai(spIds),
      ])
      const hsLoai = loaiHoSoCo(opt.tuHoSo ? parts : loaiNhe)
      for (const s of sps) s.hsLoai = hsLoai.get(s.id) ?? []
      const needs = needsRaw.sort(theoThuTu)
      const needIds = needs.map((n) => n.id)
      // Bốn thứ không cần nhau: mã của dòng, tên người rà, lịch sử sửa, mã kho của hồ sơ.
      const [{ links, mats }, ten, lichSu, matHs] = await Promise.all([
        vatTuLenhRepo.links(needIds),
        bangKeMuaRepo.tenNguoi(
          needs.map((n) => n.reviewed_by).filter((x): x is string => !!x),
        ),
        bangKeMuaService.lichSu(needIds),
        vatTuLenhRepo.matTheoMa([
          ...new Set(
            parts.map((p) => p.material_code?.trim()).filter((c): c is string => !!c),
          ),
        ]),
      ])
      for (const n of needs)
        n.reviewed_by_name = n.reviewed_by ? (ten.get(n.reviewed_by) ?? null) : null
      const dongBk: VtlNeed[] = needs
      if (!opt.tuHoSo) return { sps, dongKhongSp, needs: dongBk, links, mats, lichSu }

      // Mỗi (sản phẩm × loại) một nguồn: loại bảng kê mua đang lo thì hồ sơ đứng ngoài;
      // dòng hồ sơ trùng mã kho hoặc tên với dòng bảng kê cũng đứng ngoài (không đếm đôi).
      const hs = nhuCauTuHoSo({
        spIds,
        parts,
        mats: matHs,
        daCo: bangKeLo(needs, links),
      })
      for (const s of sps) {
        const dem = hs.dem[s.id]
        if (dem) s.hs = { ...dem, xacNhan: xacNhan.has(s.id) }
      }
      const tatCaLinks = [...links, ...hs.links]
      return {
        sps,
        dongKhongSp,
        needs: chanLechDonVi(
          [...dongBk, ...theoTenNhomBangKe(hs.needs, dongBk)].sort(theoThuTu),
          tatCaLinks,
        ),
        links: tatCaLinks,
        mats: [...mats, ...hs.mats],
        lichSu,
      }
    })(),
    donCuaLenh(lenh),
  ])

  const matById = new Map<string, VtlMat>()
  for (const m of [...don.mats, ...bangKe.mats]) matById.set(m.id, m)
  const [lanVe, ton] = await Promise.all([
    vatTuLenhRepo.lanVe(
      don.dongDon.filter((d) => d.status !== 'draft').map((d) => d.line_id),
    ),
    vatTuLenhRepo.ton([...matById.keys()]),
  ])

  return {
    lenh,
    dsLenh: await dsLenhP,
    sps: bangKe.sps,
    dongKhongSp: bangKe.dongKhongSp,
    lichSu: bangKe.lichSu,
    kq: tinhVatTuLenh({
      sps: bangKe.sps,
      needs: bangKe.needs,
      links: bangKe.links,
      mats: [...matById.values()],
      dongDon: don.dongDon,
      lanVe,
      ton,
      ghiLenh: await ghiLenhP,
    }),
  }
}

/**
 * Người đang xem ghi hẹn lại được những đơn nào (bản rà 8 bước 5) — để màn nói TRƯỚC. Cùng
 * hai cổng với route dời hẹn của đơn mua: `supply.po.manage` (là người soạn đơn của Cung
 * ứng) và "đơn của ai" (trưởng phòng Cung ứng `supply.po.manage_any`, quản trị dời được
 * mọi đơn). Quyền thật vẫn do `posService.reschedule` kiểm lúc ghi.
 */
export async function quyenHenLai(user: User): Promise<ToiHenLai> {
  if (user.role === 'admin') return { id: user.id, duoc: true, moiDon: true }
  const [duoc, moiDon] = await Promise.all([
    canAction(user, 'supply.po.manage'),
    canAction(user, 'supply.po.manage_any'),
  ])
  return { id: user.id, duoc, moiDon: duoc && moiDon }
}

export type NccCuaDon = NonNullable<Awaited<ReturnType<typeof vatTuLenhRepo.nccCuaDon>>>

/**
 * Nhà cung cấp của một đơn mua — ô thông tin của trang Một vật tư. Đọc hỏng thì trả null
 * (ô chỉ còn tên trên đơn): thông tin phụ, không được làm sập trang.
 */
export async function nccCuaDonMua(poId: string): Promise<NccCuaDon | null> {
  try {
    return await vatTuLenhRepo.nccCuaDon(poId)
  } catch (e) {
    console.error('[vat-tu-lenh] không đọc được nhà cung cấp của đơn', poId, e)
    return null
  }
}

/** Ghi chú + dấu "không phải đặt" của một lệnh, đã đổi id người ghi ra tên; mới trước. */
async function ghiCuaLenh(lsxId: string): Promise<VtlGhiLenh[]> {
  const goc = await vatTuLenhGhiRepo.theoLenh(lsxId)
  if (goc.length === 0) return []
  const ten = await bangKeMuaRepo.tenNguoi([
    ...new Set(goc.map((g) => g.created_by).filter((x): x is string => !!x)),
  ])
  return goc.map((g) => ({
    id: g.id,
    khoa: g.vt_key,
    loai: g.kind,
    noiDung: g.body,
    tenVt: g.material_name,
    aiId: g.created_by,
    ai: g.created_by ? ten.get(g.created_by) || null : null,
    luc: g.created_at,
  }))
}

/**
 * Dữ liệu cho FILE EXCEL của một lệnh (bản vẽ 7, tính năng 13): tờ Cả lệnh, mỗi sản phẩm
 * có số cần một tờ, rồi các mã có đơn mà không dòng nào chọn. Cùng `loadVatTuLenh` và
 * cùng hàm dựng hàng với màn Vật tư — file không tính lại số nào. null = lệnh không có.
 */
export async function xuatVatTuLenh(
  lsxId: string,
  homNay: string,
  capNhat: string,
  /** Tham số lọc của màn Vật tư (xuất theo chế độ xem); bỏ trống = bản đủ của cả lệnh. */
  q: ThamSoXuat = {},
): Promise<VatTuLenhExcel | null> {
  const data = await loadVatTuLenh(lsxId, { tuHoSo: true })
  if (!data) return null
  const { sp, ngoai } = data.kq
  const coTo = sp.some((s) => s.soDong > 0)
  const yc = yeuCauXuat(q, data.kq.vatTu)
  if (yc.coLoc && coTo) {
    // ĐÚNG thứ đang xem: một tờ (sản phẩm đang chọn, không thì Cả lệnh), đúng bộ lọc.
    const chon = q.sp && sp.some((s) => s.id === q.sp) ? q.sp : 'lenh'
    const cuaAi = yc.tenMua ? `người mua: ${yc.tenMua}` : ''
    const chung = { lenh: { code: data.lenh.code, khach: null }, capNhat, ngoai: [] }
    if (yc.ve)
      return {
        ...chung,
        to: [],
        tenNgoai: '',
        ve: toVeXuatVtl(data.kq, homNay, chon, yc.locVe, yc.mua),
        loc: [chuLocVeXuat(yc.locVe), cuaAi].filter(Boolean).join(' · '),
      }
    return {
      ...chung,
      // Tờ không còn hàng nào sau khi lọc thì bỏ — file nói "không khớp" thay vì bảng trống.
      to: toXuatVtl(kqXuatTheoMua(data.kq, yc.mua), homNay, chon, yc.loc).filter(
        (t) => t.n > 0,
      ),
      tenNgoai: '',
      loc: [chuLocXuat(yc.loc, VTL_LOC_LABEL), cuaAi].filter(Boolean).join(' · '),
    }
  }
  return {
    lenh: { code: data.lenh.code, khach: null },
    capNhat,
    to: coTo ? toXuatVtl(data.kq, homNay, 'tat_ca') : [],
    ngoai: ngoaiXuatVtl(ngoai),
    tenNgoai: !coTo
      ? 'Đơn đã đặt cho lệnh'
      : sp.some((s) => s.soBk > 0)
        ? 'Đơn ngoài bảng kê'
        : 'Đơn ngoài định mức',
  }
}
