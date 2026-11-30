/**
 * LƯU BẢNG CHI TIẾT THEO DÒNG (30/11/2026, chủ dự án: "khi thống kê điều chỉnh thì
 * phải xoá — không hợp trong sản xuất, họ cần thêm chi tiết mới hay cụm mới thì sao").
 *
 * Trước đây Lưu = xoá cả bảng rồi ghi lại; sổ sản lượng / gia công / giao nhận gắn
 * theo chi tiết kiểu `on delete cascade` nên cả bảng phải khoá ngay khi có sổ. Nay
 * ghép bảng gửi lên với bảng đang có:
 *  - dòng gửi kèm `id` của chính dòng lệnh đó → cập nhật tại chỗ (đổi tên vẫn giữ sổ);
 *  - không có id (dòng mới, hay dòng chép sang đợt đi theo khi gom theo mã) → khớp
 *    theo (dòng lệnh, loại, cụm, tên) với dòng còn trống; không khớp thì thêm mới;
 *  - dòng cũ không còn trong bảng gửi lên → xoá, TRỪ dòng đã có sổ → chặn.
 * Đổi loại chi tiết ↔ cụm trên dòng đã có sổ cũng chặn: số đã ghi đếm theo loại cũ.
 * Thuần, có test. Giống SAP/Dynamics: lệnh đã báo sản lượng vẫn thêm được dòng,
 * chỉ không xoá được dòng đã có số.
 */

export type DongCu = {
  id: string
  production_order_line_id: string
  kind: 'part' | 'assembly'
  cluster: string | null
  name: string
}

export type DongMoi = {
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
}

export type KeHoachGhep<R> = {
  /** Cập nhật tại chỗ: id dòng cũ + dòng mới (đã bỏ id) + thứ tự trong bảng gửi lên. */
  sua: { id: string; row: R; thuTu: number }[]
  them: { row: R; thuTu: number }[]
  xoa: string[]
  /** Không làm được — service báo lỗi, KHÔNG ghi gì. */
  chan: { name: string; ly_do: string }[]
}

const chuan = (s: string | null | undefined) =>
  String(s ?? '')
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
const khoa = (r: {
  production_order_line_id: string
  kind?: string
  cluster?: string | null
  name: string
}) =>
  [r.production_order_line_id, r.kind ?? 'part', chuan(r.cluster), chuan(r.name)].join(
    '|',
  )

export function ghepBangChiTiet<R extends DongMoi>(
  cu: readonly DongCu[],
  moi: readonly R[],
  /** id dòng đã có sổ / gia công / giao nhận. */
  daDung: ReadonlySet<string>,
): KeHoachGhep<Omit<R, 'id'>> {
  const byId = new Map(cu.map((c) => [c.id, c]))
  const lay = new Set<string>()
  const ketQua: KeHoachGhep<Omit<R, 'id'>> = { sua: [], them: [], xoa: [], chan: [] }
  const boId = (r: R): Omit<R, 'id'> => {
    const rest: Partial<R> = { ...r }
    delete rest.id
    return rest as Omit<R, 'id'>
  }
  const gan: (string | null)[] = moi.map(() => null)

  // Vòng 1: id gửi lên, phải đúng dòng lệnh (dòng chép sang đợt khác mang id đại diện → bỏ).
  moi.forEach((r, i) => {
    const c = r.id ? byId.get(r.id) : undefined
    if (
      c &&
      c.production_order_line_id === r.production_order_line_id &&
      !lay.has(c.id)
    ) {
      lay.add(c.id)
      gan[i] = c.id
    }
  })
  // Vòng 2: khớp theo khoá với dòng cũ còn trống, theo thứ tự.
  const conTrong = new Map<string, string[]>()
  for (const c of cu) {
    if (lay.has(c.id)) continue
    const k = khoa(c)
    conTrong.set(k, [...(conTrong.get(k) ?? []), c.id])
  }
  moi.forEach((r, i) => {
    if (gan[i]) return
    const ds = conTrong.get(khoa(r))
    const id = ds?.shift()
    if (id) {
      lay.add(id)
      gan[i] = id
    }
  })

  moi.forEach((r, i) => {
    const id = gan[i]
    if (!id) return void ketQua.them.push({ row: boId(r), thuTu: i })
    const c = byId.get(id)!
    if (daDung.has(id) && (r.kind ?? 'part') !== c.kind)
      ketQua.chan.push({
        name: c.name,
        ly_do: `đã có số ghi theo ${c.kind === 'assembly' ? 'cụm' : 'chi tiết'} — không đổi loại được`,
      })
    ketQua.sua.push({ id, row: boId(r), thuTu: i })
  })
  for (const c of cu) {
    if (lay.has(c.id)) continue
    if (daDung.has(c.id))
      ketQua.chan.push({
        name: c.name,
        ly_do: 'đã có số (sổ sản lượng, gia công hoặc phiếu giao nhận) — gỡ số đó trước khi bỏ dòng này',
      })
    else ketQua.xoa.push(c.id)
  }
  return ketQua
}
