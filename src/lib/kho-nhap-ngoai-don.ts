/**
 * NHẬP HÀNG KHÔNG THEO ĐƠN — logic thuần của form `/warehouse/nhap/ngoai-don`
 * (hoàn thiện A2, `docs/kho-hoan-thien.md`). Server vẫn là người quyết:
 * `stockService.createReceiptDoc` với `po_id: null` tự gắn mã lý do **N2**,
 * tự chọn kệ theo trạng thái, và chặn mọi dòng lỡ mang `po_line_id`.
 *
 * ĐIỂM THIẾT KẾ QUAN TRỌNG NHẤT không phải là bỏ bớt hai cột Đặt / Đã về.
 * Đường này dễ bị lạm dụng: nếu nhận ngoài đơn nhẹ tay hơn nhận theo đơn thì
 * người ta dùng nó để né việc mở đơn mua, và Cung ứng mất dấu công nợ. Nên
 * form BẮT CHỌN vì sao không có đơn, và nói thẳng ở chân màn rằng tờ này
 * không vào đối chiếu công nợ.
 */

/** Trạng thái lô hàng lúc nhận — cùng hai lựa chọn với phiếu nhập theo đơn. */
export type TinhTrangNhan = 'ok' | 'blocked'

export type VatTuNhan = {
  id: string
  code: string
  name: string
  unit: string
}

export type DongNhanNgoai = VatTuNhan & {
  /** Tồn hiện tại lúc thêm dòng — null = chưa tra được. Chỉ để đối chiếu mắt. */
  ton: number | null
  qty: number
  tinh_trang: TinhTrangNhan
  /** Mã khu/kệ hàng vào. Rỗng = để service tự chọn theo trạng thái. */
  bin_id: string
  note: string
  /**
   * ĐƠN GIÁ chưa VAT (30/11/2026, chủ dự án: phiếu nhập phải có giá để biết giá
   * trị tồn từng mã). Thêm dòng thì TỰ ĐIỀN giá lần nhập gần nhất (`gia_truoc`);
   * null = chưa có giá. Bản vẽ https://claude.ai/artifact/5ibomC3dWB5jy98XsE74Av
   */
  don_gia: number | null
  /**
   * THÀNH TIỀN người gõ (hoá đơn lẻ hay chỉ ghi tổng). Khác null thì đơn giá
   * TỰ CHIA = thành tiền ÷ SL — đổi SL vẫn giữ tổng tiền người ta đã trả.
   */
  tien_go: number | null
  /** Giá lần nhập gần nhất có giá (VND) — gợi ý + so lệch; null = mã chưa có giá. */
  gia_truoc: number | null
}

/**
 * VÌ SAO KHÔNG CÓ ĐƠN — bốn lựa chọn, KHÔNG phải ô gõ tự do.
 *
 * Hai người gõ "mua ngoài" và "mua lẻ" là cùng một việc mà báo cáo đếm thành
 * hai loại — đúng cái lỗi mà bộ mã lý do (0197) sinh ra để dẹp. Chọn thì đếm
 * được; gõ thì không.
 *
 * `heQua` không phải chữ trang trí: người chọn cần biết tờ này rồi AI ĐỌC và
 * đọc để làm gì, nếu không thì bốn lựa chọn chỉ là bốn cái nhãn như nhau.
 */
export type LyDoNgoaiDon = {
  readonly ma: string
  readonly nhan: string
  readonly heQua: string
  /** Bắt buộc ghi thêm một câu vào ghi chú phiếu. */
  readonly batGhiChu: boolean
  /**
   * Bắt buộc đơn giá mọi dòng (Q1 bản vẽ 30/11): có trả tiền thì phải có giá.
   * Giao kèm / hàng mượn thì không — trống là sổ tính theo BÌNH QUÂN của mã,
   * không ghi 0 (ghi 0 kéo giá trị tồn xuống).
   */
  readonly batGia: boolean
}

export const LY_DO_NGOAI_DON = [
  {
    ma: 'mua_le',
    nhan: 'Mua lẻ tiền mặt',
    heQua: 'Kho tự đi mua, chưa qua đơn. Kế toán sẽ hỏi hoá đơn tờ này.',
    batGhiChu: false,
    batGia: true,
  },
  {
    ma: 'giao_kem',
    nhan: 'NCC giao kèm, không tính tiền',
    heQua: 'Hàng bù, hàng mẫu, quà kèm lô. Không phát sinh công nợ.',
    batGhiChu: false,
    batGia: false,
  },
  {
    ma: 'muon',
    nhan: 'Hàng mượn hoặc nhận lại',
    heQua: 'Mượn xưởng bạn, hoặc lấy lại hàng đã cho mượn. Có ngày phải trả.',
    batGhiChu: false,
    batGia: false,
  },
  {
    ma: 'san_tmdt',
    nhan: 'Mua trên sàn TMĐT',
    heQua:
      'Shopee, Lazada, Tiki… — không có người giao, ghi tên sàn / shop vào ô Người giao nếu muốn.',
    batGhiChu: false,
    batGia: true,
  },
  {
    ma: 'khac',
    nhan: 'Khác',
    heQua: 'Bắt ghi một câu vào ghi chú phiếu — ô này không để trống được.',
    batGhiChu: true,
    batGia: true,
  },
] as const satisfies readonly LyDoNgoaiDon[]

export function timLyDoNgoaiDon(ma: string): LyDoNgoaiDon | null {
  return LY_DO_NGOAI_DON.find((x) => x.ma === ma) ?? null
}

/**
 * Ô "Vì sao không có đơn" GÕ TỰ DO (30/11/2026, chủ dự án: "đặt hàng sàn điện
 * tử thì đâu có người giao" — bốn lựa chọn cứng không đủ). Gõ trùng nhãn (hoặc
 * mã) một lý do sẵn thì theo luật của lý do đó; câu khác là LÝ DO TỰ GHI: chính
 * câu đó là lời giải thích nên không bắt ghi chú, nhưng có trả tiền → bắt giá.
 */
export function lyDoTuGo(text: string): LyDoNgoaiDon | null {
  const k = text.trim()
  if (!k) return null
  const thuong = k.toLowerCase()
  const san = LY_DO_NGOAI_DON.find((x) => x.ma === k || x.nhan.toLowerCase() === thuong)
  if (san) return san
  return {
    ma: 'tu_ghi',
    nhan: k,
    heQua: 'Lý do tự ghi — nhập như mua, phải có đơn giá.',
    batGhiChu: false,
    batGia: true,
  }
}

/**
 * Lý do có bắt đơn giá không, đọc từ ô `reason` server nhận. Chỉ giao kèm / hàng
 * mượn được để trống giá; lý do tự ghi cũng bắt. Không có lý do (đường cũ) thì
 * không bắt.
 */
export function batGiaTheoNhan(nhan: string | null | undefined): boolean {
  return lyDoTuGo(nhan ?? '')?.batGia ?? false
}

/** Server nhận lý do dưới dạng NHÃN (ô `reason` của phiếu) — tra ngược ra lý do. */
export function lyDoTheoNhan(nhan: string | null | undefined): LyDoNgoaiDon | null {
  const k = (nhan ?? '').trim()
  return LY_DO_NGOAI_DON.find((x) => x.nhan === k) ?? null
}

const tron = (n: number) => Math.round(n * 10_000) / 10_000

/**
 * Giá của một dòng: đơn giá + thành tiền, và đơn giá có phải TỰ CHIA từ thành
 * tiền không. Thành tiền gõ tay thắng (đó là số trên hoá đơn); SL = 0 thì chưa
 * chia được → đơn giá null.
 */
export function giaDong(r: Pick<DongNhanNgoai, 'qty' | 'don_gia' | 'tien_go'>): {
  don_gia: number | null
  thanh_tien: number | null
  tu_chia: boolean
} {
  if (r.tien_go != null) {
    return {
      don_gia: r.qty > 0 ? tron(r.tien_go / r.qty) : null,
      thanh_tien: r.tien_go,
      tu_chia: true,
    }
  }
  return {
    don_gia: r.don_gia,
    thanh_tien: r.don_gia != null ? Math.round(r.qty * r.don_gia) : null,
    tu_chia: false,
  }
}

/**
 * Lệch xa giá lần trước (Q4): từ 3 lần trở lên, hai chiều — bắt lỗi gõ thừa /
 * thiếu số 0 (850 → 85.000). Chỉ NHẮC, không chặn: giá lẻ biến động thật.
 * Trả hệ số (gấp mấy lần, hoặc 1/mấy) hoặc null khi không lệch / không so được.
 */
export function lechGia(gia: number | null, giaTruoc: number | null): number | null {
  if (gia == null || giaTruoc == null || !(gia > 0) || !(giaTruoc > 0)) return null
  const k = gia / giaTruoc
  return k >= 3 || k <= 1 / 3 ? k : null
}

/**
 * Thêm một mã vào lưới. MỘT MÃ MỘT DÒNG: chọn lại mã đã có thì không đẻ dòng
 * thứ hai (hai dòng cùng mã là hai lần cộng tồn mà người đọc chỉ thấy một) —
 * trả chỉ số dòng cũ để màn nhảy tới ô số của nó. Cùng luật với phiếu xuất.
 */
export function themDongNhan(
  rows: DongNhanNgoai[],
  vt: VatTuNhan,
  ton: number | null,
  giaTruoc: number | null = null,
): { rows: DongNhanNgoai[]; index: number; trung: boolean } {
  const i = rows.findIndex((r) => r.id === vt.id)
  if (i >= 0) return { rows, index: i, trung: true }
  return {
    rows: [
      ...rows,
      {
        ...vt,
        ton,
        qty: 0,
        tinh_trang: 'ok',
        bin_id: '',
        note: '',
        // Q3: tự điền giá lần trước — thủ kho chỉ sửa khi khác.
        don_gia: giaTruoc,
        tien_go: null,
        gia_truoc: giaTruoc,
      },
    ],
    index: rows.length,
    trung: false,
  }
}

/**
 * Tổng của phiếu. Tách "dùng được" và "vào khoá" chứ không chỉ một con số:
 * hai thứ đó đi vào hai rổ tồn khác nhau (0194), và người nhận phải thấy
 * mình vừa khoá bao nhiêu TRƯỚC khi ghi sổ.
 */
export function tinhTongNhan(rows: DongNhanNgoai[]): {
  so_dong: number
  tong: number
  dung_duoc: number
  vao_khoa: number
  /** Tổng thành tiền các dòng CÓ giá (chưa VAT). */
  tien: number
  /** Số dòng có số Nhận mà đã có giá. */
  co_gia: number
} {
  let tien = 0
  let co_gia = 0
  let so_dong = 0
  let tong = 0
  let dung_duoc = 0
  let vao_khoa = 0
  for (const r of rows) {
    if (!(r.qty > 0)) continue
    so_dong++
    tong += r.qty
    if (r.tinh_trang === 'blocked') vao_khoa += r.qty
    else dung_duoc += r.qty
    const g = giaDong(r)
    if (g.thanh_tien != null && g.don_gia != null && g.don_gia > 0) {
      co_gia++
      tien += g.thanh_tien
    }
  }
  return { so_dong, tong, dung_duoc, vao_khoa, tien, co_gia }
}

export type DauPhieuNgoai = {
  /** Tên người / đơn vị giao. KHÔNG bắt buộc từ 30/11/2026 — mua trên sàn không có người giao. */
  nguoi_giao: string
  /** Câu gõ tự do; trùng nhãn / mã trong `LY_DO_NGOAI_DON` thì theo luật lý do đó. */
  ly_do: string
  supplier_doc_no: string
  doc_date: string
  note: string
}

export type KiemNhapNgoai =
  | { ok: true }
  | {
      ok: false
      reason:
        | 'thieu_ly_do'
        | 'thieu_ghi_chu'
        | 'khong_dong'
        | 'so_khong_hop_le'
        | 'khoa_thieu_ly_do'
        | 'thieu_gia'
        | 'gia_khong_hop_le'
      message: string
      /** Ô phải sửa: tên ô đầu phiếu, hoặc chỉ số dòng. */
      focus: 'nguoi_giao' | 'ly_do' | 'ghi_chu' | number
    }

/**
 * Vì sao CHƯA ghi sổ được — theo thứ tự đọc của đầu phiếu rồi tới lưới. Câu
 * nào cũng chỉ được tới đúng ô phải sửa (luật kiểm của `/design-lab`: hành
 * động bị chặn phải nói vướng gì VÀ cách gỡ).
 *
 * Dòng khoá thiếu lý do chặn ở đây VÀ ở schema server — lý do đi theo lô
 * suốt đời nó, là thứ Cung ứng đọc để quyết trả NCC hay nhận giá giảm.
 */
export function kiemTruocGhiSoNgoai(
  head: DauPhieuNgoai,
  rows: DongNhanNgoai[],
): KiemNhapNgoai {
  const ly = lyDoTuGo(head.ly_do)
  if (!ly) {
    return {
      ok: false,
      reason: 'thieu_ly_do',
      message: 'Chưa ghi vì sao không có đơn',
      focus: 'ly_do',
    }
  }
  if (ly.batGhiChu && !head.note.trim()) {
    return {
      ok: false,
      reason: 'thieu_ghi_chu',
      message: `Lý do “${ly.nhan}” phải ghi rõ một câu vào ghi chú phiếu`,
      focus: 'ghi_chu',
    }
  }
  const iSai = rows.findIndex((r) => !Number.isFinite(r.qty) || r.qty < 0)
  if (iSai >= 0) {
    return {
      ok: false,
      reason: 'so_khong_hop_le',
      message: `Dòng ${iSai + 1} ${rows[iSai].code}: số Nhận không hợp lệ`,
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
          : 'Chưa dòng nào có số Nhận',
      focus: rows.length === 0 ? -1 : 0,
    }
  }
  const iKhoa = rows.findIndex(
    (r) => r.qty > 0 && r.tinh_trang === 'blocked' && !r.note.trim(),
  )
  if (iKhoa >= 0) {
    return {
      ok: false,
      reason: 'khoa_thieu_ly_do',
      message: `${rows[iKhoa].code} khai “sai quy cách” — ghi lý do vào ô Ghi chú của dòng`,
      focus: iKhoa,
    }
  }
  const iGiaSai = rows.findIndex((r) => {
    if (!(r.qty > 0)) return false
    const g = giaDong(r)
    return g.don_gia != null && (!Number.isFinite(g.don_gia) || g.don_gia < 0)
  })
  if (iGiaSai >= 0) {
    return {
      ok: false,
      reason: 'gia_khong_hop_le',
      message: `Dòng ${iGiaSai + 1} ${rows[iGiaSai].code}: đơn giá không hợp lệ`,
      focus: iGiaSai,
    }
  }
  if (ly.batGia) {
    const thieuGia = rows
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => r.qty > 0 && !((giaDong(r).don_gia ?? 0) > 0))
    if (thieuGia.length > 0) {
      const { r, i } = thieuGia[0]
      return {
        ok: false,
        reason: 'thieu_gia',
        message:
          thieuGia.length === 1
            ? `Còn 1 dòng chưa có giá: dòng ${i + 1} · ${r.name}`
            : `Còn ${thieuGia.length} dòng chưa có giá — đầu tiên: dòng ${i + 1} · ${r.name}`,
        focus: i,
      }
    }
  }
  return { ok: true }
}

/** Một dòng đọc được từ ô "Dán từ Excel": mã · SL · đơn giá (tuỳ chọn). */
export type DongDan = { code: string; qty: number; gia: number | null }

/** Số kiểu VN: "1.390" = 1390, "12,5" = 12.5, "5.000,50" = 5000.5; trống → null. */
export function docSoDan(raw: string): number | null {
  let t = raw.trim().replace(/\s|đ|₫|vnd/gi, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : NaN
}

/**
 * ĐỌC Ô "DÁN TỪ EXCEL" — mỗi dòng: Mã ⇥ SL ⇥ Đơn giá (cột giá tuỳ chọn). Dòng
 * tiêu đề (cột SL không phải số) bị bỏ qua; dòng hỏng trả lỗi kèm số dòng để
 * người dán biết sửa ở đâu, không nuốt im.
 */
export function docDanExcel(text: string): { rows: DongDan[]; loi: string[] } {
  const rows: DongDan[] = []
  const loi: string[] = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const cot = line.split('\t').map((c) => c.trim())
    const [code, slRaw = '', giaRaw = ''] = cot
    const sl = docSoDan(slRaw)
    if (i === 0 && (sl == null || Number.isNaN(sl))) return // dòng tiêu đề
    if (!code) return void loi.push(`Dòng ${i + 1}: thiếu mã`)
    if (sl == null || Number.isNaN(sl) || sl <= 0)
      return void loi.push(`Dòng ${i + 1} ${code}: SL "${slRaw}" không đọc được`)
    const gia = docSoDan(giaRaw)
    if (gia != null && (Number.isNaN(gia) || gia < 0))
      return void loi.push(`Dòng ${i + 1} ${code}: đơn giá "${giaRaw}" không đọc được`)
    rows.push({ code, qty: sl, gia })
  })
  return { rows, loi }
}

/**
 * Đếm đơn mua CÒN MỞ của người giao vừa chọn.
 *
 * Khớp theo TÊN vì phiếu nhập lưu `counterparty` là chuỗi, không phải khoá
 * ngoại — và vì danh sách đơn mở cũng chỉ mang tên NCC. So sau khi gọn khoảng
 * trắng và bỏ phân biệt hoa thường; không so gần đúng, thà không cảnh báo còn
 * hơn cảnh báo nhầm NCC rồi người dùng học cách bỏ qua dải đó.
 */
export function donMoCuaNcc(
  nguoiGiao: string,
  pos: readonly { code: string; supplier_name: string }[],
): { code: string; supplier_name: string }[] {
  const k = nguoiGiao.trim().toLowerCase().replace(/\s+/g, ' ')
  if (!k) return []
  return pos.filter(
    (p) => p.supplier_name.trim().toLowerCase().replace(/\s+/g, ' ') === k,
  )
}
