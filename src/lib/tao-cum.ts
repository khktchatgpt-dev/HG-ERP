import { DEFAULT_ASSEMBLY_NAME } from './default-assembly'
import { cuoiTruocCum } from './chi-tiet-trong-cum'
import { khoaCum } from './khoa-cum'
import { isPurchasedGroup } from './stage-route'

/**
 * TẠO CỤM NGAY TRÊN BẢNG CHI TIẾT (bản vẽ 12/12/2026 21UqkvksR61CnjjF4GTU7W, duyệt
 * Q1–Q7). Đo 12/12: 22/76 mã của 14 lệnh đang chạy không có cụm nào — chỉ "Nạp từ BOM"
 * mới đẻ được dòng CỤM, mà hồ sơ SP của chúng chưa khai cụm. Nay thống kê gõ tên cụm
 * vào cột Cụm của chi tiết, máy chỉ ra cụm nào chưa có dòng CỤM, bấm một nút là tạo.
 * Thuần — màn Bảng chi tiết và máy chủ dùng chung.
 */

export type DongCum = {
  production_order_line_id: string
  kind: 'part' | 'assembly'
  cluster?: string | null
  name: string
  group_code?: string | null
  /** Lộ trình khai riêng — hàng ngoài khung có khai (gỗ đi Gỗ) thì vẫn vào sổ. */
  stages?: readonly string[] | null
}

export type CumThieu = {
  production_order_line_id: string
  /** Tên cụm theo cách viết của dòng ĐẦU tiên gõ nó (Q: "cụm chân" = "Cụm chân"). */
  cluster: string
  /** Số chi tiết đã gõ cụm này. */
  n: number
  /** Nhóm vật tư nhiều nhất trong các chi tiết — dòng CỤM mang nhóm đó (lộ trình nhóm). */
  group_code: string | null
}

/**
 * Ngoài khung (ngũ kim, gỗ, bao bì…) không qua công đoạn nên không vào cụm (Q5) — cùng
 * vị từ "ngoài khung" của lưới: khai lộ trình riêng thì vẫn là chi tiết vào sổ.
 */
export const laHangMua = (r: Pick<DongCum, 'kind' | 'group_code' | 'stages'>) =>
  r.kind === 'part' &&
  isPurchasedGroup(r.group_code) &&
  !(r.stages && r.stages.length > 0)

/**
 * Cụm đã có chi tiết gõ tên nhưng CHƯA có dòng CỤM, theo từng dòng lệnh, giữ thứ tự
 * xuất hiện. Hàng mua bỏ qua (Q5). Xoá dòng CỤM thì chi tiết giữ tên → cụm lại hiện ở
 * đây để tạo lại (Q7).
 */
export function cumThieuDong<T extends DongCum>(rows: readonly T[]): CumThieu[] {
  const coDong = new Set(
    rows
      .filter((r) => r.kind === 'assembly')
      .map((r) => r.production_order_line_id + '|' + khoaCum(r.cluster || r.name)),
  )
  const out = new Map<string, CumThieu & { nhom: Map<string, number> }>()
  for (const r of rows) {
    if (r.kind !== 'part' || laHangMua(r)) continue
    const k = khoaCum(r.cluster)
    if (!k) continue
    const key = r.production_order_line_id + '|' + k
    if (coDong.has(key)) continue
    const x = out.get(key) ?? {
      production_order_line_id: r.production_order_line_id,
      cluster: (r.cluster ?? '').trim().replace(/\s+/g, ' '),
      n: 0,
      group_code: null,
      nhom: new Map<string, number>(),
    }
    x.n++
    if (r.group_code) x.nhom.set(r.group_code, (x.nhom.get(r.group_code) ?? 0) + 1)
    out.set(key, x)
  }
  return [...out.values()].map(({ nhom, ...x }) => ({
    ...x,
    group_code: [...nhom.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
  }))
}

/**
 * Chèn dòng CỤM (do `taoDong` dựng) ngay trước chi tiết ĐẦU TIÊN của mỗi cụm thiếu.
 * `chi` = chỉ tạo cho các dòng lệnh này (mặc định: mọi dòng). Trả bảng mới + các dòng
 * vừa tạo (màn tô viền "kiểm lại" ô số cụm / SP — Q3).
 */
export function chenDongCum<T extends DongCum>(
  rows: readonly T[],
  taoDong: (c: CumThieu) => T,
  chi?: ReadonlySet<string>,
): { rows: T[]; moi: T[] } {
  const thieu = cumThieuDong(rows).filter(
    (c) => !chi || chi.has(c.production_order_line_id),
  )
  if (!thieu.length) return { rows: [...rows], moi: [] }
  const cho = new Map(
    thieu.map((c) => [c.production_order_line_id + '|' + khoaCum(c.cluster), c]),
  )
  const out: T[] = []
  const moi: T[] = []
  for (const r of rows) {
    if (r.kind === 'part' && !laHangMua(r)) {
      const key = r.production_order_line_id + '|' + khoaCum(r.cluster)
      const c = cho.get(key)
      if (c) {
        const d = taoDong(c)
        out.push(d)
        moi.push(d)
        cho.delete(key)
      }
    }
    out.push(r)
  }
  return { rows: out, moi }
}

/**
 * Q6 — mã đã ghi sổ theo CỤM MẶC NHIÊN thì không chia cụm thật được: số đã ghi nằm trên
 * dòng "Cụm khung (mặc nhiên)", tách sang cụm mới là đoán. Trả các dòng lệnh vướng:
 * dòng lệnh có cụm mặc nhiên ĐÃ CÓ SỐ (`coSo`) mà bản nháp thêm một dòng CỤM thật MỚI
 * (chưa có id). Hôm nay (12/12/2026) 0/22 mã rơi vào đây.
 */
export function vuongCumMacNhien(
  cu: readonly (DongCum & { id: string })[],
  nhap: readonly (DongCum & { id?: string | null })[],
  coSo: (id: string) => boolean,
): string[] {
  const kMn = khoaCum(DEFAULT_ASSEMBLY_NAME)
  const coMn = new Set(
    cu
      .filter(
        (r) =>
          r.kind === 'assembly' && khoaCum(r.cluster || r.name) === kMn && coSo(r.id),
      )
      .map((r) => r.production_order_line_id),
  )
  if (!coMn.size) return []
  const out = new Set<string>()
  for (const r of nhap)
    if (
      r.kind === 'assembly' &&
      !r.id &&
      coMn.has(r.production_order_line_id) &&
      khoaCum(r.cluster || r.name) !== kMn
    )
      out.add(r.production_order_line_id)
  return [...out]
}

/**
 * Chi tiết vừa vào một cụm (cụm vừa tạo, hoặc vừa gõ / gán tên cụm) dừng ngay trước công
 * đoạn cụm bắt đầu — như dòng nạp từ BOM (`components.service` đặt `final_stage`). Thiếu
 * bước này thì chi tiết đang có của mã phẳng vẫn đi hết phôi → hàn → nguội → sơn, hiện lẻ
 * ở Hàn cạnh dòng CỤM. Chỉ dòng `chon` trả true, và chỉ chi tiết CHƯA khai khoảng / lộ
 * trình riêng (người thắng máy). Ngược lại: dòng `chon` đã RỜI cụm (ô Cụm trống) mà
 * `final_stage` đúng là mốc máy đặt thì trả về trống — bỏ cụm không làm chi tiết kẹt ở phôi.
 */
export function chotCuoiTrongCum<
  T extends DongCum & { first_stage?: string | null; final_stage?: string | null },
>(rows: readonly T[], chon: (r: T) => boolean, cumBatDauMacDinh: string | null): T[] {
  const cum = new Map<string, T>()
  for (const r of rows)
    if (r.kind === 'assembly')
      cum.set(r.production_order_line_id + '|' + khoaCum(r.cluster || r.name), r)
  return rows.map((r) => {
    if (r.kind !== 'part' || !chon(r) || (r.stages && r.stages.length > 0)) return r
    if (r.first_stage) return r
    if (!khoaCum(r.cluster)) {
      const mayDat = cuoiTruocCum(cumBatDauMacDinh, r.group_code)
      return mayDat && r.final_stage === mayDat ? { ...r, final_stage: null } : r
    }
    if (r.final_stage) return r
    const asm = cum.get(r.production_order_line_id + '|' + khoaCum(r.cluster))
    const cuoi = asm
      ? cuoiTruocCum(asm.first_stage ?? cumBatDauMacDinh, r.group_code)
      : null
    return cuoi ? { ...r, final_stage: cuoi } : r
  })
}
