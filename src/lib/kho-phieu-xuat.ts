/**
 * PHIẾU XUẤT THEO THỰC TẾ LẤY — logic thuần của form `/warehouse/xuat`
 * (Bước 2 Kho). Không so định mức (chủ dự án chốt 16/09/2026): sổ chỉ cần
 * biết xuất mã gì, bao nhiêu, cho lệnh hay tổ nào. Server
 * (`stockService.createIssueDoc`) vẫn là người quyết: guard trạng thái lệnh,
 * guard tồn, guard giữ chỗ, mã X1 tự gắn cho lệnh.
 */

import { maTheoHuong, type MaLyDoKho } from './kho-ma-ly-do'
import { heSoCua, type DonViKhac } from './don-vi-khac'

export type LoaiXuat = 'lsx' | 'daily'

const soVn = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })

/** Vật tư vừa chọn từ ô tìm — phần tối thiểu màn cần, không kéo cả hồ sơ. */
export type VatTuChon = {
  id: string
  code: string
  name: string
  unit: string
}

export type DongXuat = VatTuChon & {
  /** Tồn dùng được (`qty_ok`) lúc thêm dòng — null = chưa tra được. */
  qty_ok: number | null
  qty: number
  note: string
  /**
   * Gõ theo ĐƠN VỊ KHÁC (0314): `dv` = đơn vị đã chọn, `so_dv` = số gõ theo nó; `qty`
   * vẫn là số theo ĐVT kho (= so_dv × hệ số, `veSoKho`). Không có = gõ thẳng ĐVT kho.
   */
  dv?: string
  so_dv?: number
  /**
   * Đang mở ô khai đơn vị mới ngay dưới dòng (bản vẽ Xuất hàng 09/12/2026, Q5): chưa
   * Lưu / Thôi thì CHƯA ghi sổ được — số đang gõ có thể là theo đơn vị sắp khai.
   */
  khai?: boolean
}

/**
 * Mã lý do cho XUẤT LẺ: hướng ra, không cần duyệt, không phải cấp theo lệnh
 * (X1 — đường "Cho lệnh SX" đã gắn tự động), không phải trả NCC / kiểm kê
 * (hai đường đó có màn riêng). Còn lại: X8 cấp cho tổ sản xuất (không gắn lệnh),
 * X2 bù hao ngoài định mức (vẫn gắn lệnh), X6 dùng chung / sửa chữa, X7 khác.
 */
export const LY_DO_XUAT_LE: readonly MaLyDoKho[] = maTheoHuong('out').filter(
  (x) =>
    x.ma !== 'X1' &&
    !x.canDuyet &&
    !x.doiUng.includes('po_line') &&
    !x.doiUng.includes('stocktake'),
)

/**
 * LÝ DO ĐIỀN SẴN cho mỗi phiếu xuất mới (09/12/2026). Kho xuất gần như chỉ để cấp
 * cho tổ sản xuất (đo 09/12: 32/33 phiếu gõ tay), nên phiếu mở ra đã mang sẵn lý do
 * đó — thủ kho chỉ đổi khi xuất sửa máy / việc khác. Sau mỗi lần ghi sổ ô này VỀ LẠI
 * mặc định chứ không giữ lý do vừa dùng: giữ "sửa chữa" là cả xấp phiếu cấp tổ sau
 * đó mang nhầm mã mà không ai để ý.
 */
export const LY_DO_XUAT_MAC_DINH = 'X8'

/**
 * Lý do bày ở ô chọn của màn Xuất hàng, theo thứ tự hay dùng: mặc định đứng đầu.
 * Bỏ mã đòi gắn LỆNH (X2) — phiếu xuất không chọn lệnh (04/12/2026).
 */
export const LY_DO_XUAT_CHON: readonly MaLyDoKho[] = [
  ...LY_DO_XUAT_LE.filter((x) => x.ma === LY_DO_XUAT_MAC_DINH),
  ...LY_DO_XUAT_LE.filter(
    (x) => x.ma !== LY_DO_XUAT_MAC_DINH && !x.doiUng.includes('lsx'),
  ),
]

/**
 * Trạng thái lệnh XUẤT vật tư được — một tập cho cả ô chọn lệnh của màn lẫn
 * guard của `stockService.createIssueDoc`, lệch nhau là "cho chọn rồi mới báo".
 *
 * 'completed' mở 27/10/2026 (chủ dự án: "lệnh đã hoàn thành nhưng chưa có dữ
 * liệu vẫn cho nhập để hoàn thiện như thực tế"): Kho vào nhịp trễ hơn xưởng, lệnh
 * đóng rồi mới ghi bù phần tổ đã lấy. Guard tồn + giữ chỗ vẫn chặn như thường —
 * lệnh đã xong không giữ chỗ, nên lấn hàng của lệnh đang chạy phải ghi lý do.
 */
export const LSX_XUAT_DUOC = ['approved', 'in_progress', 'completed'] as const

/** Nhãn trạng thái lệnh trên phiếu xuất. */
export function nhanTrangThaiLenh(status: string): string {
  if (status === 'in_progress') return 'đang SX'
  if (status === 'completed') return 'đã xong · ghi bù'
  return 'đã duyệt'
}

/** Mã lý do này có đòi gắn LỆNH không (X2 có, X6/X7 không). */
export function lyDoCanLenh(ma: string | null): boolean {
  return !!ma && LY_DO_XUAT_LE.some((x) => x.ma === ma && x.doiUng.includes('lsx'))
}

/** Mã lý do đòi ghi diễn giải (X7 "Xuất khác" — không thì "Khác" nuốt mọi phiếu). */
export function canDienGiai(ma: string | null): boolean {
  return !!ma && LY_DO_XUAT_LE.some((x) => x.ma === ma && x.doiUng.includes('reason'))
}

/**
 * CÂU GỢI Ý theo mã (05/12/2026, chủ dự án: "cho phép nhập lý do tuỳ ý hoặc gợi ý").
 * Mã X* giữ để báo cáo gom được; câu là chữ tự do, gợi ý chỉ để gõ nhanh.
 */
export const GOI_Y_DIEN_GIAI: Readonly<Record<string, readonly string[]>> = {
  X8: ['Cấp bù hao hụt', 'Cấp đổi hàng lỗi'],
  X6: [
    'Sửa chữa máy',
    'Bảo trì máy định kỳ',
    'Sửa nhà xưởng',
    'Bảo hộ lao động',
    'Vệ sinh xưởng',
    'Dùng chung cho tổ',
  ],
  X7: ['Làm mẫu', 'Hàng mẫu gửi khách', 'Dùng văn phòng', 'Cho mượn'],
}

/** Chữ ghi vào `reason` của phiếu: "X6 · Xuất dùng chung · sửa chữa — thay nhám máy chà". */
export function lyDoGhiSo(ma: string, dienGiai: string): string | null {
  const x = LY_DO_XUAT_LE.find((l) => l.ma === ma)
  if (!x) return dienGiai.trim() || null
  const d = dienGiai.trim()
  return `${x.ma} · ${x.nhan}${d ? ` — ${d}` : ''}`
}

/*
 * ─── Ô LÝ DO GỘP MỘT (09/12/2026, chủ dự án: "phần lý do có cho nhập tay không") ───
 * Trước đó là HAI ô: chọn loại (mã) + gõ diễn giải. Người gõ chỉ thấy ô chọn nên không
 * biết gõ ở đâu (đo: 0/33 phiếu có diễn giải). Nay MỘT ô: gõ thẳng hoặc chọn câu gợi ý;
 * loại (mã X8/X6/X7) đi theo câu — câu gợi ý mang sẵn loại, câu gõ tay thì đoán theo chữ
 * và đổi được bằng dòng "Ghi … · loại khác". Phiếu vẫn lưu hai thứ như cũ: mã + diễn giải.
 */

/** Một dòng của ô Lý do: câu ghi lên phiếu + mã loại. `moi` = câu gõ tay chưa có trong gợi ý. */
export type LyDoCau = { cau: string; ma: string; moi?: boolean }

export const LY_DO_CAU_MAX = 300

const LOAI_NGAN: Readonly<Record<string, string>> = {
  X8: 'Sản xuất',
  X6: 'Dùng chung · sửa chữa',
  X7: 'Khác',
}
/** Tên NGẮN của loại — cột phải của danh sách gợi ý, dòng nhỏ dưới ô. */
export const tenLoaiLyDo = (ma: string): string =>
  LOAI_NGAN[ma] ?? LY_DO_XUAT_LE.find((x) => x.ma === ma)?.nhan ?? ma

const gon = (s: string) => s.trim().replace(/\s+/g, ' ')
const khoa = (s: string) => gon(s).toLowerCase()
const boDau = (s: string) =>
  khoa(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
const nhanMa = (ma: string) => LY_DO_XUAT_CHON.find((x) => x.ma === ma)?.nhan ?? ''

/** Câu đang hiện trong ô: diễn giải nếu có, không thì chính tên loại. */
export function lyDoHien(ma: string, dienGiai: string): LyDoCau | null {
  const cau = gon(dienGiai) || nhanMa(ma)
  return cau ? { cau, ma } : null
}

/** Câu vừa chọn → hai trường của phiếu. Chọn đúng tên loại thì diễn giải để trống. */
export function tachLyDo(c: LyDoCau): { ly_do: string; dien_giai: string } {
  const cau = gon(c.cau).slice(0, LY_DO_CAU_MAX)
  return { ly_do: c.ma, dien_giai: khoa(cau) === khoa(nhanMa(c.ma)) ? '' : cau }
}

/**
 * Đoán loại của câu GÕ TAY theo chữ (có dấu — "màu" không phải "mẫu"). Không khớp gì
 * thì là việc chính của Kho: cấp cho sản xuất. Chỉ là xếp sẵn dòng đầu, người gõ đổi được.
 */
const DAU_HIEU: readonly [string, readonly string[]][] = [
  ['X6', ['sửa', 'bảo trì', 'bảo dưỡng', 'vệ sinh', 'bảo hộ', 'dùng chung', 'nhà xưởng']],
  ['X7', ['mẫu', 'văn phòng', 'mượn', 'biếu', 'tặng']],
]
export function doanLoaiLyDo(cau: string): string {
  const t = khoa(cau)
  return (
    DAU_HIEU.find(([, tu]) => tu.some((x) => t.includes(x)))?.[0] ?? LY_DO_XUAT_MAC_DINH
  )
}

/**
 * Mọi câu chọn được, theo thứ tự: câu máy này ghi gần đây → từng loại (tên loại rồi câu
 * soạn sẵn). Tên loại đòi diễn giải ("Xuất khác") KHÔNG đứng một mình — chọn nó là phiếu
 * không ghi sổ được. Một câu một dòng (không phân biệt hoa thường), câu gần đây thắng.
 */
export function dsLyDo(ganDay: readonly LyDoCau[]): LyDoCau[] {
  const out: LyDoCau[] = []
  const da = new Set<string>()
  const them = (cau: string, ma: string) => {
    const t = gon(cau)
    if (!t || da.has(t.toLowerCase()) || !nhanMa(ma)) return
    da.add(t.toLowerCase())
    out.push({ cau: t, ma })
  }
  for (const g of ganDay) them(g.cau, g.ma)
  for (const x of LY_DO_XUAT_CHON) {
    if (!x.doiUng.includes('reason')) them(x.nhan, x.ma)
    for (const c of GOI_Y_DIEN_GIAI[x.ma] ?? []) them(c, x.ma)
  }
  return out
}

/**
 * Gợi ý theo chữ đang gõ (không phân biệt dấu). Chưa gõ gì → cả danh sách, câu ĐANG
 * CHỌN đứng đầu (Enter / Tab ngang qua ô không đổi lý do). Câu chưa có trong danh sách
 * → thêm ba dòng "ghi câu này" cho ba loại, loại đoán được đứng trước.
 */
export function locLyDo(
  q: string,
  ganDay: readonly LyDoCau[],
  dang?: LyDoCau | null,
): LyDoCau[] {
  const tat = dsLyDo(ganDay)
  const t = gon(q).slice(0, LY_DO_CAU_MAX)
  if (!t) {
    if (!dang) return tat
    const i = tat.findIndex((x) => khoa(x.cau) === khoa(dang.cau))
    return i < 0 ? [dang, ...tat] : [tat[i], ...tat.filter((_, j) => j !== i)]
  }
  const k = boDau(t)
  const dung = tat.filter((x) => khoa(x.cau) === t.toLowerCase())
  const khop = tat.filter((x) => !dung.includes(x) && boDau(x.cau).includes(k))
  if (dung.length) return [...dung, ...khop]
  const doan = doanLoaiLyDo(t)
  const ma = [doan, ...LY_DO_XUAT_CHON.map((x) => x.ma).filter((m) => m !== doan)]
  return [...khop, ...ma.map((m) => ({ cau: t, ma: m, moi: true }))]
}

/** Nhớ câu vừa ghi sổ lên đầu danh sách gần đây (tối đa `max`, một câu một dòng). */
export function nhoLyDo(
  ganDay: readonly LyDoCau[],
  c: Pick<LyDoCau, 'cau' | 'ma'>,
  max = 8,
): LyDoCau[] {
  const t = gon(c.cau)
  const cu = ganDay.map((g) => ({ cau: g.cau, ma: g.ma }))
  if (!t) return cu
  return [
    { cau: t, ma: c.ma },
    ...cu.filter((g) => khoa(g.cau) !== t.toLowerCase()),
  ].slice(0, max)
}

/**
 * Thêm một mã vào lưới. MỘT MÃ MỘT DÒNG: chọn lại mã đã có thì không đẻ dòng
 * thứ hai (hai dòng cùng mã là hai lần trừ tồn mà người đọc chỉ thấy một) —
 * trả về chỉ số dòng cũ để màn nhảy tới ô số của nó.
 */
export function themDong(
  rows: DongXuat[],
  vt: VatTuChon,
  qty_ok: number | null,
): { rows: DongXuat[]; index: number; trung: boolean } {
  const i = rows.findIndex((r) => r.id === vt.id)
  if (i >= 0) return { rows, index: i, trung: true }
  return {
    rows: [...rows, { ...vt, qty_ok, qty: 0, note: '' }],
    index: rows.length,
    trung: false,
  }
}

export function tinhTongXuat(rows: DongXuat[]): { so_dong: number; tong: number } {
  let so_dong = 0
  let tong = 0
  for (const r of rows) {
    if (r.qty > 0) {
      so_dong++
      tong += r.qty
    }
  }
  return { so_dong, tong }
}

/**
 * Tổng của phiếu TÁCH theo ĐVT kho (bản vẽ 09/12/2026): "1,25 Kg · 2 Bì · 4 Đôi". Cộng
 * Kg với Cái thành một số là số vô nghĩa (chân bảng cũ: "tổng chỉ để đếm"). Thứ tự theo
 * dòng xuất hiện đầu tiên; đơn vị so không phân biệt hoa thường, giữ cách viết đầu tiên.
 */
export function tongTheoDvt(rows: DongXuat[]): { unit: string; qty: number }[] {
  const m = new Map<string, { unit: string; qty: number }>()
  for (const r of rows) {
    // Dòng đang khai đơn vị: số đang gõ chưa biết theo đơn vị nào — chưa tính.
    if (!(r.qty > 0) || r.khai) continue
    const k = r.unit.trim().toLowerCase()
    const cu = m.get(k)
    if (cu) cu.qty = Number((cu.qty + r.qty).toFixed(6))
    else m.set(k, { unit: r.unit, qty: r.qty })
  }
  return [...m.values()]
}

export type DauPhieuXuat = {
  loai: LoaiXuat
  lsx_id: string
  ly_do: string
  /** Tổ lấy (cho lệnh) hoặc bộ phận nhận (xuất lẻ). */
  to: string
  /** Nơi nhận trong danh mục (0311) — null khi chưa chọn. */
  recipient_id: string | null
  nguoi_lay: string
  /** Diễn giải gõ tự do kèm mã lý do (05/12/2026) — "thay nhám máy chà 3"… */
  dien_giai: string
  doc_date: string
}

export type KiemXuat =
  | { ok: true }
  | {
      ok: false
      reason:
        | 'thieu_lenh'
        | 'thieu_ly_do'
        | 'thieu_dien_giai'
        | 'thieu_to'
        | 'khong_dong'
        | 'so_khong_hop_le'
        | 'vuot_ton'
        | 'dang_khai_dv'
      message: string
      /** Ô phải sửa: tên ô đầu phiếu, hoặc chỉ số dòng. */
      focus: 'lenh' | 'ly_do' | 'dien_giai' | 'to' | number
    }

/**
 * Vì sao CHƯA ghi sổ được — theo thứ tự câu hỏi của đầu phiếu (1 xuất cho →
 * 2 lệnh / lý do → 3 tổ) rồi tới lưới. Câu nào cũng chỉ được tới ô phải sửa.
 * Vượt tồn chặn ở đây vì server cũng chặn (không có đường "xuất âm").
 */
export function kiemTruocGhiSoXuat(head: DauPhieuXuat, rows: DongXuat[]): KiemXuat {
  if (head.loai === 'daily' && !head.ly_do) {
    return {
      ok: false,
      reason: 'thieu_ly_do',
      message: 'Chưa chọn lý do xuất lẻ',
      focus: 'ly_do',
    }
  }
  if (head.loai === 'lsx' || lyDoCanLenh(head.ly_do)) {
    if (!head.lsx_id) {
      return {
        ok: false,
        reason: 'thieu_lenh',
        message: 'Chưa chọn lệnh sản xuất',
        focus: 'lenh',
      }
    }
  }
  if (head.loai === 'daily' && canDienGiai(head.ly_do) && !head.dien_giai.trim()) {
    return {
      ok: false,
      reason: 'thieu_dien_giai',
      message: 'Lý do "Xuất khác" phải ghi diễn giải — gõ hoặc chọn câu gợi ý',
      focus: 'dien_giai',
    }
  }
  if (!head.to.trim()) {
    return {
      ok: false,
      reason: 'thieu_to',
      message: head.loai === 'lsx' ? 'Chưa chọn tổ lấy' : 'Chưa chọn bộ phận nhận',
      focus: 'to',
    }
  }
  const iKhai = rows.findIndex((r) => r.khai)
  if (iKhai >= 0) {
    return {
      ok: false,
      reason: 'dang_khai_dv',
      message: `${rows[iKhai].code} đang khai đơn vị — bấm Lưu đơn vị hoặc Thôi`,
      focus: iKhai,
    }
  }
  const iSai = rows.findIndex((r) => !Number.isFinite(r.qty) || r.qty < 0)
  if (iSai >= 0) {
    return {
      ok: false,
      reason: 'so_khong_hop_le',
      message: `Dòng ${iSai + 1} ${rows[iSai].code}: số Lần này không hợp lệ`,
      focus: iSai,
    }
  }
  if (!rows.some((r) => r.qty > 0)) {
    return {
      ok: false,
      reason: 'khong_dong',
      message:
        rows.length === 0
          ? 'Chưa có dòng nào — tìm mã ở ô cuối lưới'
          : 'Chưa dòng nào có số Lần này',
      focus: rows.length === 0 ? -1 : 0,
    }
  }
  const iVuot = rows.findIndex((r) => thieuTon(r) != null)
  if (iVuot >= 0) {
    const r = rows[iVuot]
    return {
      ok: false,
      reason: 'vuot_ton',
      // Số kiểu VN như mọi chỗ khác (thử 28/10/2026: "xuất 999999 nhưng tồn 753").
      message: `${r.code} xuất ${soVn(r.qty)} nhưng tồn dùng được ${soVn(r.qty_ok ?? 0)} — sửa số hoặc bỏ dòng`,
      focus: iVuot,
    }
  }
  return { ok: true }
}

/** Xuất quá tồn dùng được — trả phần thiếu, null khi đủ hoặc chưa tra được tồn. */
export function thieuTon(
  r: Pick<DongXuat, 'qty' | 'qty_ok'> & { khai?: boolean },
): number | null {
  // Đang khai đơn vị: số gõ có thể là theo đơn vị sắp khai — chưa so tồn được.
  if (r.qty_ok == null || r.khai) return null
  return r.qty > r.qty_ok ? r.qty - r.qty_ok : null
}

/**
 * Đưa NHIỀU mã vào lưới cùng lúc — "Lấy hàng của lệnh" (Kho đợt 2 · Bước 4).
 * Mã đã có trong lưới thì GIỮ dòng cũ (người dùng có thể đã sửa số), không đè,
 * không đẻ dòng thứ hai — trả số mã bị bỏ qua để màn nói ra.
 */
export function themTuLenh(
  rows: DongXuat[],
  chon: (VatTuChon & { qty_ok: number | null; qty: number })[],
): { rows: DongXuat[]; them: number; trung: number } {
  let out = rows
  let them = 0
  let trung = 0
  for (const c of chon) {
    const r = themDong(
      out,
      { id: c.id, code: c.code, name: c.name, unit: c.unit },
      c.qty_ok,
    )
    if (r.trung) {
      trung++
      continue
    }
    out = r.rows.map((x, i) => (i === r.index ? { ...x, qty: c.qty } : x))
    them++
  }
  return { rows: out, them, trung }
}

/**
 * Ghi chú của một dòng khi ghi sổ / in.
 */
export function ghiChuDongXuat(r: DongXuat): string | null {
  // Từ 0316 "300 Con" nằm ở cột riêng của sổ (`unit_entered`/`qty_entered`), không
  // nhét vào ghi chú nữa — in và trang phiếu bày từ cột đó.
  return r.note.trim() || null
}

/**
 * NHỚ ĐƠN VỊ LẦN TRƯỚC (Q2, bản vẽ 09/12/2026). Dòng vừa thêm (chưa gõ số, chưa chọn
 * đơn vị) của mã lần trước xuất theo Con → chọn sẵn Con. Đơn vị không còn trong danh
 * sách khai thì thôi — về ĐVT kho.
 */
export function apDvQuen(
  rows: DongXuat[],
  quen: Record<string, string>,
  dvTheoMa: Record<string, DonViKhac[]>,
): DongXuat[] {
  return rows.map((r) => {
    const u = quen[r.id]
    if (!u || r.qty !== 0 || r.dv || r.khai) return r
    const f = heSoCua(u, r.unit, dvTheoMa[r.id] ?? [])
    return f == null || f === 1 ? r : { ...r, dv: u, so_dv: 0 }
  })
}
