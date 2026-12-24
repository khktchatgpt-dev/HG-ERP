import '@/events/register' // handler báo lệch kết cấu (bus không tự nạp handler)
import { emit } from '@/events/bus'
import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { productProfileRepo, productsRepo } from '@/modules/dept/technical/technical.repo'
import { productsService } from '@/modules/dept/technical/technical.service'
import {
  NHOM_KHUNG,
  boHopLe,
  vetKhung,
  xemKhungVeHoSo,
  type GhiKhung,
  type KvHoSo,
  type KvLenh,
  type XemKhung,
} from '@/lib/khung-ve-ho-so'
import { componentsRepo, type ComponentRow } from './components.repo'
import { lsxLinesRepo, type LsxLine } from './lsx-lines.repo'
import { canSeedProfile } from './perms'
import { productionRepo } from './production.repo'

/**
 * KHUNG CỦA BẢNG CHI TIẾT → ĐỊNH MỨC HỒ SƠ SẢN PHẨM (Phần 4, 24/12/2026). Luật ở
 * `lib/khung-ve-ho-so` (thuần, có test); đây chỉ nạp hai phía, gác quyền, gọi luật và
 * ghi qua `productsService.capNhatKhungTuLenh` — như bảng kê mua → hồ sơ (Phần 2),
 * không mở đường ghi riêng vào bảng định mức.
 *
 * Màn Bảng chi tiết ĐÃ có ô "Khởi tạo hồ sơ SP" cho hồ sơ CHƯA có định mức sản xuất
 * (`seedPartsFromShaping`), và đã tự ghi cụm, lộ trình cụm, số cụm / SP về hồ sơ lúc
 * Lưu. Đường này lấp phần còn thiếu: hồ sơ ĐÃ có khung nhưng khác bản xưởng đang làm —
 * trước đó chỉ giao việc "báo lệch" cho Kỹ thuật.
 *
 * Quyền: XEM TRƯỚC = người sửa được bảng chi tiết (`production.shaping.manage`); GHI =
 * thêm `canSeedProfile`, đúng luật của ô Khởi tạo hồ sơ SP (Kỹ thuật / Kế hoạch / Giám
 * đốc / Thống kê) — không thêm quyền mới, siết thì siết ở một chỗ.
 *
 * MỘT SẢN PHẨM NẰM TRÊN NHIỀU DÒNG LỆNH (nhiều đợt giao), mỗi dòng mang bản bảng chi
 * tiết riêng. Bản xem trước lấy bản của MỘT dòng lệnh — dòng người bấm chỉ định, không
 * thì bản mà NHIỀU dòng lệnh đang mang nhất (bằng nhau thì dòng đứng trước) — và nói có
 * bao nhiêu dòng đang mang bản khung khác (`banKhac`). Đo 24/12: 76 sản phẩm có khung
 * trên 14 lệnh đang chạy, chỉ 1 sản phẩm có các bản khác nhau (BN0222HG-IR, lệnh 02
 * ROSCO: dòng đầu khác 8 dòng còn lại — lấy dòng đầu là lấy đúng bản lẻ loi).
 */

/** Xem trước = người sửa được bảng chi tiết của lệnh (thống kê, kế hoạch, giám đốc). */
export const QUYEN_XEM_KHUNG_VE_HO_SO = 'production.shaping.manage'

const soHoacNull = (v: unknown): number | null => (v == null || v === '' ? null : Number(v))
const laKhung = (g: string | null | undefined) =>
  (g ?? '').trim().toUpperCase() === NHOM_KHUNG

/** Bản khung của một dòng lệnh. */
type BanKhung = { line: LsxLine; dong: KvLenh[]; vet: string }

type KhungCuaLenh = {
  lsx: { id: string; code: string }
  /** id hồ sơ → các bản khung của nó, theo thứ tự dòng trên lệnh. */
  theoSp: Map<string, BanKhung[]>
  /** Số dòng lệnh có khung nhưng chưa gắn hồ sơ sản phẩm. */
  khongHoSo: number
}

export type KhungVeHoSoKq = XemKhung & {
  lenh: { id: string; code: string }
  sp: { id: string; code: string; name: string }
  /** Dòng lệnh mà bản xem trước lấy khung; null = sản phẩm chưa có khung trên lệnh. */
  dongLenh: { id: string; sl: number; giao: string | null } | null
  /** Số dòng lệnh của sản phẩm có khung trên bảng chi tiết. */
  soBan: number
  /** Trong đó bao nhiêu dòng mang bản khung KHÁC bản đang xem. */
  banKhac: number
}

/** Một dòng của bảng tổng quan cả lệnh. */
export type KhungVeHoSoDong = Pick<
  KhungVeHoSoKq,
  'sp' | 'dongLenh' | 'dem' | 'thieuSl' | 'chan' | 'soBan' | 'banKhac'
>

const dongKhung = (c: ComponentRow): KvLenh => ({
  ten: c.name,
  cum: c.cluster,
  vatLieu: c.material_type,
  a: soHoacNull(c.spec_thickness_mm),
  b: soHoacNull(c.spec_width_mm),
  day: soHoacNull(c.wall_thickness_mm),
  dai: soHoacNull(c.spec_length_mm),
  sl: soHoacNull(c.qty_per_unit),
  dvt: c.unit,
})

async function napLenh(lsxId: string): Promise<KhungCuaLenh> {
  const [lsx, lines, comps] = await Promise.all([
    productionRepo.findById(lsxId),
    lsxLinesRepo.listLines(lsxId),
    componentsRepo.listByLsx(lsxId),
  ])
  if (!lsx) throw NotFound('Lệnh sản xuất này không còn — tải lại trang.')

  // Dòng cụm (`assembly`) không lấy: định mức hồ sơ ở cấp chi tiết, cụm đi theo tên cụm
  // trên từng dòng chi tiết — cùng cách với tờ Khung của Cung ứng.
  const theoDong = new Map<string, KvLenh[]>()
  for (const c of comps) {
    if (c.kind !== 'part' || !laKhung(c.group_code)) continue
    const ds = theoDong.get(c.production_order_line_id) ?? []
    ds.push(dongKhung(c))
    theoDong.set(c.production_order_line_id, ds)
  }

  const theoSp = new Map<string, BanKhung[]>()
  let khongHoSo = 0
  for (const line of lines) {
    const dong = theoDong.get(line.id)
    if (!dong?.length) continue
    if (!line.product_id) {
      khongHoSo += 1
      continue
    }
    const ds = theoSp.get(line.product_id) ?? []
    ds.push({ line, dong, vet: vetKhung(dong) })
    theoSp.set(line.product_id, ds)
  }
  return { lsx: { id: lsx.id, code: lsx.code }, theoSp, khongHoSo }
}

async function napHoSo(productId: string) {
  const [sp, parts, clusters] = await Promise.all([
    productsRepo.findById(productId),
    productProfileRepo.parts(productId),
    productProfileRepo.clusters(productId),
  ])
  if (!sp) return null
  const tenCum = new Map(clusters.map((c) => [c.id, c.name]))
  const hs: KvHoSo[] = parts
    .filter((p) => laKhung(p.group_code))
    .map((p) => ({
      id: p.id,
      ten: p.part_name,
      cum: p.cluster_id ? (tenCum.get(p.cluster_id) ?? null) : null,
      vatLieu: p.material_kind,
      a: soHoacNull(p.dim_a_mm),
      b: soHoacNull(p.dim_b_mm),
      day: soHoacNull(p.wall_thickness_mm),
      dai: soHoacNull(p.cut_length_mm),
      sl: soHoacNull(p.qty),
    }))
  return { sp, hs }
}

/** Bản mà nhiều dòng lệnh mang nhất; bằng nhau thì dòng đứng trước trên lệnh. */
function banPhoBien(ban: BanKhung[]): BanKhung | undefined {
  const dem = new Map<string, number>()
  for (const b of ban) dem.set(b.vet, (dem.get(b.vet) ?? 0) + 1)
  let chon: BanKhung | undefined
  for (const b of ban)
    if (!chon || (dem.get(b.vet) ?? 0) > (dem.get(chon.vet) ?? 0)) chon = b
  return chon
}

/** Ghép bản khung của một sản phẩm với hồ sơ của nó. Không gác quyền — người gọi gác. */
async function tinhSp(
  nap: KhungCuaLenh,
  productId: string,
  lineId?: string,
): Promise<KhungVeHoSoKq & { ghi: GhiKhung }> {
  const hoSo = await napHoSo(productId)
  if (!hoSo) throw NotFound('Sản phẩm này không còn trong thư viện — tải lại trang.')
  const ban = nap.theoSp.get(productId) ?? []
  const chon = lineId ? ban.find((b) => b.line.id === lineId) : banPhoBien(ban)
  if (lineId && !chon)
    throw NotFound('Dòng lệnh này không có khung trên bảng chi tiết — tải lại trang.')

  const xem = xemKhungVeHoSo({
    lenh: chon?.dong ?? [],
    hs: hoSo.hs,
    coHoSo: true,
    khoa: !!hoSo.sp.locked_at,
  })
  return {
    ...xem,
    lenh: nap.lsx,
    sp: { id: hoSo.sp.id, code: hoSo.sp.code, name: hoSo.sp.name },
    dongLenh: chon
      ? {
          id: chon.line.id,
          sl: Number(chon.line.qty) || 0,
          giao: chon.line.ship_label ?? chon.line.ship_date ?? null,
        }
      : null,
    soBan: ban.length,
    banKhac: chon ? ban.filter((b) => b.vet !== chon.vet).length : 0,
  }
}

/** Bản xem trước của một sản phẩm trong lệnh, kèm đúng thứ sẽ ghi. Không gác quyền. */
export async function tinhKhungVeHoSo(
  lsxId: string,
  productId: string,
  lineId?: string,
): Promise<KhungVeHoSoKq & { ghi: GhiKhung }> {
  return tinhSp(await napLenh(lsxId), productId, lineId)
}

/** Tổng quan cả lệnh: mỗi sản phẩm có khung một dòng. Không gác quyền. */
export async function tinhKhungLenh(
  lsxId: string,
): Promise<{ lenh: { id: string; code: string }; dong: KhungVeHoSoDong[]; khongHoSo: number }> {
  const nap = await napLenh(lsxId)
  const dong = await Promise.all(
    [...nap.theoSp.keys()].map(async (productId): Promise<KhungVeHoSoDong> => {
      const k = await tinhSp(nap, productId)
      return {
        sp: k.sp,
        dongLenh: k.dongLenh,
        dem: k.dem,
        thieuSl: k.thieuSl,
        chan: k.chan,
        soBan: k.soBan,
        banKhac: k.banKhac,
      }
    }),
  )
  return { lenh: nap.lsx, dong, khongHoSo: nap.khongHoSo }
}

export const khungVeHoSoService = {
  /** Cả lệnh: sản phẩm nào có khung khác hồ sơ, khác bao nhiêu dòng. */
  async tongQuan(user: User, lsxId: string) {
    await assertAction(user, QUYEN_XEM_KHUNG_VE_HO_SO)
    return tinhKhungLenh(lsxId)
  },

  /** Một sản phẩm: hồ sơ sẽ thêm dòng nào, sửa ô nào, dòng nào chỉ hồ sơ có, vướng gì. */
  async xemTruoc(
    user: User,
    input: { lsx_id: string; product_id: string; line_id?: string | null },
  ): Promise<KhungVeHoSoKq & { duocGhi: boolean }> {
    await assertAction(user, QUYEN_XEM_KHUNG_VE_HO_SO)
    const [{ ghi: _ghi, ...kq }, duocGhi] = await Promise.all([
      tinhKhungVeHoSo(input.lsx_id, input.product_id, input.line_id ?? undefined),
      canSeedProfile(user),
    ])
    return { ...kq, duocGhi }
  },

  /**
   * Ghi bản xem trước vào khung của định mức hồ sơ. `bo` = dòng khung chỉ hồ sơ có mà
   * người bấm đã tick bỏ; không tick thì dòng đó giữ nguyên. Từ chối khi còn vướng, khi
   * hai phía đã đổi từ lúc xem (`phien`), khi `bo` có dòng không thuộc danh sách "chỉ hồ
   * sơ có", hoặc khi không còn gì để ghi.
   */
  async capNhat(
    user: User,
    input: {
      lsx_id: string
      product_id: string
      line_id?: string | null
      phien: string
      bo: string[]
    },
  ): Promise<{ added: number; updated: number; removed: number }> {
    await assertAction(user, QUYEN_XEM_KHUNG_VE_HO_SO)
    if (!(await canSeedProfile(user)))
      throw Forbidden('Bạn chưa được ghi định mức vào hồ sơ sản phẩm.')
    const k = await tinhKhungVeHoSo(
      input.lsx_id,
      input.product_id,
      input.line_id ?? undefined,
    )
    if (k.chan) throw BadRequest(k.chan, 'KHUNG_VUONG')
    if (k.phien !== input.phien)
      throw Conflict(
        'Bảng chi tiết hoặc định mức hồ sơ vừa có người sửa — xem lại rồi cập nhật.',
        'DA_DOI',
      )
    const xoa = boHopLe(k.chiHoSo, input.bo)
    if (!xoa)
      throw BadRequest(
        'Chỉ bỏ được dòng khung mà bảng chi tiết không có — xem lại rồi cập nhật.',
        'BO_SAI',
      )
    if (k.dem.moi + k.dem.doi + xoa.length === 0)
      throw BadRequest('Khung ở hồ sơ đã khớp bảng chi tiết của lệnh.', 'DA_KHOP')

    const kq = await productsService.capNhatKhungTuLenh(user.id, k.sp.id, k.lenh.code, {
      ...k.ghi,
      xoa,
    })
    // Hồ sơ vừa đổi → việc "báo lệch kết cấu" của lệnh tính lại (hết lệch thì ghi đã khớp).
    // Mượn đúng sự kiện mà lượt Lưu bảng chi tiết phát: handler chỉ so lại hai phía.
    await emit({
      name: 'production.components.saved',
      lsx_id: input.lsx_id,
      saved_by: user.id,
    })
    return kq
  },
}
