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
  /** Lộ trình chụp trên dòng (0288); null = theo nhóm vật tư / hồ sơ. */
  stages?: string[] | null
  group_code?: string | null
  first_stage?: string | null
  final_stage?: string | null
}

export type DongMoi = {
  id?: string | null
  production_order_line_id: string
  kind?: 'part' | 'assembly'
  cluster?: string | null
  name: string
  stages?: string[] | null
  group_code?: string | null
  first_stage?: string | null
  final_stage?: string | null
}

/** Lộ trình HIỆU LỰC của một dòng (null = không suy được → không xét). */
export type TuyenCua = (r: DongMoi) => readonly string[] | null

export type KeHoachGhep<R> = {
  /** Cập nhật tại chỗ: id dòng cũ + dòng mới (đã bỏ id) + thứ tự trong bảng gửi lên. */
  sua: { id: string; row: R; thuTu: number }[]
  them: { row: R; thuTu: number }[]
  xoa: string[]
  /** Tập con của `xoa`: dòng ĐÃ CÓ SỐ được xoá kèm số (chỉ khi `choXoaSo`). */
  xoaSo: { id: string; name: string }[]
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
  /** id dòng đã có sổ / gia công / giao nhận → các công đoạn đã có số. */
  daDung: ReadonlyMap<string, ReadonlySet<string>>,
  /** Tên công đoạn cho câu chặn (mặc định: mã). */
  nhan: (stage: string) => string = (s) => s,
  /**
   * Lộ trình hiệu lực — service truyền lib/stage-route.componentRoute (cùng hàm màn
   * Lộ trình bày), để cả "theo mặc định → khai riêng thiếu công đoạn" cũng bị bắt.
   * Mặc định: chỉ xét lộ trình khai rõ trên dòng.
   */
  tuyen: TuyenCua = (r) => r.stages ?? null,
  /**
   * 03/12/2026 (chủ dự án: "xoá chi tiết / cụm thì xoá luôn phần của nó trong phiếu
   * ghi, để thống kê chính xác"): `true` = dòng đã có số mà bị bỏ khỏi bảng thì XOÁ
   * (DB cascade kéo theo dòng sổ / gia công / giao), ghi tên vào `xoaSo` để service
   * kiểm phiếu đã nhận và dọn phiếu rỗng. Chỉ bật khi người dùng đã xác nhận.
   * Đổi loại / bỏ công đoạn đã có số vẫn chặn.
   */
  choXoaSo = false,
): KeHoachGhep<Omit<R, 'id'>> {
  const byId = new Map(cu.map((c) => [c.id, c]))
  const lay = new Set<string>()
  const ketQua: KeHoachGhep<Omit<R, 'id'>> = {
    sua: [],
    them: [],
    xoa: [],
    xoaSo: [],
    chan: [],
  }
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
    // Bỏ khỏi lộ trình một công đoạn ĐÃ CÓ SỐ (01/12/2026): số vẫn nằm trong sổ nhưng
    // không còn được đếm. Chỉ xét công đoạn có trong lộ trình CŨ (số ở công đoạn ngoài
    // lộ trình — chặng thành phẩm — vốn không theo lộ trình dòng).
    const coSo = daDung.get(id)
    const tuCu = coSo ? tuyen(c) : null
    const tuMoi = tuCu ? tuyen(r) : null
    if (coSo && tuCu && tuMoi) {
      const bo = tuCu.filter((s) => coSo.has(s) && !tuMoi.includes(s))
      if (bo.length)
        ketQua.chan.push({
          name: c.name,
          ly_do: `đã có số ở ${bo.map(nhan).join(', ')} — không bỏ công đoạn đó khỏi lộ trình được`,
        })
    }
    ketQua.sua.push({ id, row: boId(r), thuTu: i })
  })
  for (const c of cu) {
    if (lay.has(c.id)) continue
    if (daDung.has(c.id) && choXoaSo) {
      ketQua.xoa.push(c.id)
      ketQua.xoaSo.push({ id: c.id, name: c.name })
    } else if (daDung.has(c.id))
      ketQua.chan.push({
        name: c.name,
        ly_do:
          'đã có số (sổ sản lượng, gia công hoặc phiếu giao nhận) — cần xác nhận xoá kèm số mới bỏ được dòng này',
      })
    else ketQua.xoa.push(c.id)
  }
  return ketQua
}
