/**
 * THEO DÕI SẢN XUẤT CỦA GIÁM ĐỐC — luật tính của danh sách lệnh (`/exec/production`,
 * bản vẽ duyệt 28/12/2026, https://claude.ai/artifact/1Q8ErhzsNUsrpSyQBf3m6p màn 1).
 *
 * Mỗi lệnh đang mở một dòng: còn bao nhiêu ngày tới hạn, từng công đoạn được mấy %,
 * đang VƯỚNG GÌ và PHÒNG NÀO GỠ. Service chỉ nạp số; mọi kết luận nằm ở đây. Ô đếm
 * và bảng lọc cùng gọi `khopLoc` nên số trên ô luôn bằng số dòng khi bấm. Thuần, có test.
 */

/** Tới hạn xuất trong chừng này ngày thì vào nhóm "Tới hạn". */
export const NGAY_TOI_HAN = 14
/** Lệnh đang làm mà quá chừng này ngày không có dòng sổ nào là "Ngừng ghi sổ". */
export const NGAY_NGUNG_GHI = 7

/** Công đoạn luôn có cột; công đoạn khác chỉ thành cột khi có lệnh đã ghi số ở đó. */
export const COT_LUON_BAY = ['phoi', 'han', 'nguoi', 'son'] as const

export type GdsxCongDoan = { done: number; needed: number }

/** Hàng đang ở điểm gia công, tách theo đơn vị (không cộng cụm với bộ). */
export type GdsxOGiaCong = { cum: number; bo: number }

export type GdsxLenh = {
  id: string
  code: string
  khach: string | null
  status: string
  /** Hạn xuất, ISO `yyyy-mm-dd`. */
  han: string | null
  /** Tổng dòng sản phẩm của lệnh. */
  so_dong: number
  /** Số dòng đã có bảng chi tiết. */
  co_bang: number
  /** công đoạn → đã làm / cần (đã chặn trần từng dòng). Thiếu khoá = lệnh không đi qua. */
  cd: Record<string, GdsxCongDoan>
  /** Ngày sổ gần nhất (null = chưa có sổ). */
  ghi_cuoi: string | null
  /** Đơn mua đã gửi NCC, quá ngày hẹn mà chưa về đủ — gồm cả đơn gộp nhiều lệnh. */
  don_tre: number
  o_gia_cong: GdsxOGiaCong
}

export type GdsxVuong = { text: string; phong: 'Kỹ thuật' | 'Cung ứng' | 'Sản xuất' }

export type GdsxDong = GdsxLenh & {
  /** Số ngày tới hạn xuất; âm = đã quá hạn; null = lệnh chưa có hạn. */
  con: number | null
  /** Số ngày từ dòng sổ cuối — chỉ tính cho lệnh đang làm. */
  im: number | null
  /** Việc vướng, quan trọng nhất trước. */
  vuong: GdsxVuong[]
}

export type GdsxLoc = 'qua_han' | 'toi_han' | 'ngung_ghi' | 'don_tre'

export const GDSX_LOC: readonly GdsxLoc[] = ['qua_han', 'toi_han', 'ngung_ghi', 'don_tre']

const ngay = (iso: string) => iso.slice(0, 10)

/** Số ngày từ `a` tới `b` (lịch, không múi giờ). */
export function soNgay(a: string, b: string): number {
  const t = (s: string) => Date.parse(`${ngay(s)}T00:00:00Z`)
  return Math.round((t(b) - t(a)) / 86_400_000)
}

/** Đơn đã gửi NCC, đang chờ hàng. Đơn nháp / chờ duyệt không phải NCC trễ. */
const DA_GUI = new Set(['ordered', 'confirmed', 'in_transit', 'partial'])
export const daGuiNcc = (status: string) => DA_GUI.has(status)

export type GdsxDonMua = {
  id: string
  status: string
  expected_at: string | null
  /** Lệnh chính + các lệnh mua hộ (đơn gộp). */
  lsx_ids: string[]
}

/**
 * Số đơn mua trễ hẹn theo từng lệnh. Đơn GỘP nhiều lệnh tính cho MỌI lệnh nó mua hộ:
 * hàng chưa về thì lệnh nào cũng thiếu, không riêng lệnh đứng tên trên đơn.
 */
export function demDonTre(pos: GdsxDonMua[], today: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const p of pos) {
    if (!daGuiNcc(p.status) || !p.expected_at || ngay(p.expected_at) >= today) continue
    for (const id of new Set(p.lsx_ids)) out.set(id, (out.get(id) ?? 0) + 1)
  }
  return out
}

/** Việc vướng của một lệnh, xếp theo thứ tự phải gỡ trước. */
export function vuongCua(
  l: Pick<GdsxLenh, 'co_bang' | 'so_dong' | 'ghi_cuoi' | 'don_tre'>,
  im: number | null,
): GdsxVuong[] {
  const out: GdsxVuong[] = []
  const tre: GdsxVuong = { text: `${l.don_tre} đơn mua trễ`, phong: 'Cung ứng' }
  const chuaBang = l.co_bang === 0
  const chuaSo = !l.ghi_cuoi

  if (chuaBang) out.push({ text: 'Thiếu bảng chi tiết', phong: 'Kỹ thuật' })
  // Chưa làm mà vật tư trễ: vật tư là lý do, đứng trước "chưa có sổ".
  if (l.don_tre > 0 && (chuaSo || chuaBang)) out.push(tre)
  if (chuaSo && !chuaBang) out.push({ text: 'Chưa có sổ', phong: 'Sản xuất' })
  if (im != null && im > NGAY_NGUNG_GHI)
    out.push({ text: `Ngừng ghi ${im} ngày`, phong: 'Sản xuất' })
  if (l.don_tre > 0 && !chuaSo && !chuaBang) out.push(tre)
  if (!chuaBang && l.co_bang < l.so_dong)
    out.push({
      text: `${l.so_dong - l.co_bang} dòng chưa có bảng chi tiết`,
      phong: 'Kỹ thuật',
    })
  return out
}

/** Dựng các dòng, xếp theo hạn xuất (chưa có hạn xuống cuối) rồi theo mã. */
export function dungDong(lenh: GdsxLenh[], today: string): GdsxDong[] {
  return lenh
    .map((l) => {
      const im =
        l.status === 'in_progress' && l.ghi_cuoi ? soNgay(l.ghi_cuoi, today) : null
      return {
        ...l,
        con: l.han ? soNgay(today, l.han) : null,
        im,
        vuong: vuongCua(l, im),
      }
    })
    .sort(
      (a, b) =>
        (a.con ?? Infinity) - (b.con ?? Infinity) || a.code.localeCompare(b.code, 'vi'),
    )
}

export function khopLoc(d: GdsxDong, loc: GdsxLoc): boolean {
  switch (loc) {
    case 'qua_han':
      return d.con != null && d.con < 0
    case 'toi_han':
      return d.con != null && d.con >= 0 && d.con <= NGAY_TOI_HAN
    case 'ngung_ghi':
      return d.im != null && d.im > NGAY_NGUNG_GHI
    case 'don_tre':
      return d.don_tre > 0
  }
}

export function khopTim(d: GdsxDong, tim: string): boolean {
  const t = tim.trim().toLowerCase()
  return !t || `${d.code} ${d.khach ?? ''}`.toLowerCase().includes(t)
}

export type GdsxNhom = { ten: string; dong: GdsxDong[] }

/** Chia nhóm theo hạn xuất; nhóm rỗng thì bỏ. */
export function chiaNhom(dong: GdsxDong[]): GdsxNhom[] {
  return [
    { ten: 'Quá hạn xuất', dong: dong.filter((d) => khopLoc(d, 'qua_han')) },
    {
      ten: `Tới hạn trong ${NGAY_TOI_HAN} ngày`,
      dong: dong.filter((d) => khopLoc(d, 'toi_han')),
    },
    {
      ten: 'Còn thời gian',
      dong: dong.filter((d) => d.con != null && d.con > NGAY_TOI_HAN),
    },
    { ten: 'Chưa có hạn xuất', dong: dong.filter((d) => d.con == null) },
  ].filter((n) => n.dong.length > 0)
}

/** Ô phần trăm của một công đoạn — bốn nghĩa khác nhau, không được lẫn. */
export type GdsxO =
  | { loai: 'pt'; pt: number }
  /** Có bảng chi tiết, công đoạn có việc, chưa dòng sổ nào. */
  | { loai: 'chua_so' }
  /** Lệnh chưa dòng nào có bảng chi tiết — không biết cần bao nhiêu. */
  | { loai: 'chua_bang' }
  /** Lệnh không đi qua công đoạn này. */
  | { loai: 'khong_qua' }

export function oCua(l: GdsxLenh, code: string): GdsxO {
  if (l.co_bang === 0) return { loai: 'chua_bang' }
  const c = l.cd[code]
  if (!c || c.needed <= 0) return { loai: 'khong_qua' }
  if (c.done <= 0) return { loai: 'chua_so' }
  // Làm tròn XUỐNG: 99,6% mà bày 100% là báo xong khi chưa xong.
  return { loai: 'pt', pt: Math.floor((100 * c.done) / c.needed) }
}

/** Công đoạn nào thành cột (theo thứ tự danh mục), công đoạn nào chưa có số để nói ra. */
export function chiaCot(
  lenh: GdsxLenh[],
  thuTu: readonly string[],
): { cot: string[]; chua_co_so: string[] } {
  const luon = new Set<string>(COT_LUON_BAY)
  const coSo = (c: string) => lenh.some((l) => (l.cd[c]?.done ?? 0) > 0)
  const diQua = (c: string) => lenh.some((l) => (l.cd[c]?.needed ?? 0) > 0)
  const cot = thuTu.filter((c) => luon.has(c) || coSo(c))
  return { cot, chua_co_so: thuTu.filter((c) => !cot.includes(c) && diQua(c)) }
}
