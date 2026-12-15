import { khoaCum } from './khoa-cum'
import { routeForGroup } from './stage-route'

/**
 * CHI TIẾT THÊM TAY VÀO MỘT CỤM ĐÃ CÓ thì dừng ngay trước công đoạn cụm bắt đầu
 * (11/12/2026). Thuần, có test.
 *
 * Dòng nạp từ BOM và dòng thêm từ Dán sổ đã làm vậy; dòng GÕ TAY ở Bảng chi tiết thì
 * không — nó mang công đoạn cuối trống nên đi hết lộ trình nhóm (phôi → hàn → nguội →
 * sơn). Lệnh 02 ROSCO, ghế Sofa: "Pat LK mê chân sau" và "Thanh chống tựa" gõ tay vào
 * cụm đã có, sang Ghi sản lượng công đoạn Hàn vẫn hiện thành hai dòng chi tiết lẻ bên
 * cạnh bốn dòng cụm. Một luật cho cả hai đường thêm tay (màn Bảng chi tiết, Dán sổ).
 */

export type DongTrongBang = {
  /** Dòng đang có trên lệnh — trống = dòng mới. */
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
  group_code?: string | null
  first_stage?: string | null
  final_stage?: string | null
  stages?: readonly string[] | null
}

/**
 * Công đoạn ngay TRƯỚC công đoạn cụm bắt đầu, trên lộ trình nhóm vật tư của chi tiết.
 * null = không định vị được (cụm chưa có công đoạn đầu, nhóm không qua công đoạn đó,
 * hoặc cụm bắt đầu ngay đầu lộ trình) → để chi tiết đi theo lộ trình nhóm như cũ.
 */
export function cuoiTruocCum(
  cumBatDau: string | null | undefined,
  groupCode: string | null | undefined,
): string | null {
  const route = routeForGroup(groupCode)
  const idx = cumBatDau ? route.indexOf(cumBatDau) : -1
  return idx > 0 ? route[idx - 1] : null
}

const khoaCumDong = (lineId: string, ten: string | null | undefined) =>
  `${lineId}|${khoaCum(ten)}`

/**
 * Bảng đem lưu → cùng bảng, trong đó chi tiết MỚI (chưa có id) nằm trong một cụm có
 * dòng cụm trên cùng dòng lệnh được đặt công đoạn cuối = ngay trước công đoạn cụm bắt
 * đầu. Không đụng: dòng cụm, chi tiết ngoài cụm, và chi tiết đã khai khoảng / lộ trình
 * riêng (người thắng máy).
 *
 * Dòng ĐANG CÓ (có id) mặc định không đụng — trừ khi truyền `cu`: dòng có id mà tên cụm
 * cũ khác tên cụm gửi lên (VỪA VÀO cụm trong lượt lưu này) cũng được đặt, nếu nó chưa
 * có số ở công đoạn nào sau mốc dừng (`daDung`). 15/12/2026, lệnh 01 GIGA: tên cụm DÁN
 * vào cột Cụm (Ctrl+V) không qua bước đặt mốc của màn, chi tiết vào cụm mà vẫn đi
 * Hàn · Nguội · Sơn cạnh dòng CỤM. Máy chủ là chốt cuối cho mọi đường vào cụm.
 */
export function datCuoiChoChiTietMoi<R extends DongTrongBang>(
  bang: readonly R[],
  cu?: readonly { id: string; cluster?: string | null }[],
  daDung?: ReadonlyMap<string, ReadonlySet<string>>,
): R[] {
  const cumCu = new Map((cu ?? []).map((c) => [c.id, khoaCum(c.cluster)]))
  const cum = new Map<string, R>()
  for (const r of bang) {
    if (r.kind !== 'assembly') continue
    for (const ten of [r.name, r.cluster]) {
      const k = khoaCumDong(r.production_order_line_id, ten)
      if (khoaCum(ten) && !cum.has(k)) cum.set(k, r)
    }
  }
  return bang.map((r) => {
    if ((r.kind ?? 'part') !== 'part' || !khoaCum(r.cluster)) return r
    if (r.id && (!cumCu.has(r.id) || cumCu.get(r.id) === khoaCum(r.cluster))) return r
    if (r.first_stage || r.final_stage || (r.stages && r.stages.length > 0)) return r
    const asm = cum.get(khoaCumDong(r.production_order_line_id, r.cluster))
    const cuoi = asm ? cuoiTruocCum(asm.first_stage, r.group_code) : null
    if (!cuoi) return r
    // Đã có số ở công đoạn sau mốc dừng → để nguyên (đặt mốc là bỏ công đoạn có số).
    const truoc = routeForGroup(r.group_code)
    const giu = new Set(truoc.slice(0, truoc.indexOf(cuoi) + 1))
    if (r.id && [...(daDung?.get(r.id) ?? [])].some((s) => !giu.has(s))) return r
    return { ...r, final_stage: cuoi }
  })
}
