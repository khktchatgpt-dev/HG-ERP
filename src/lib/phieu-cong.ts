/**
 * GHI THÊM CỘNG VÀO PHIẾU ĐÃ CÓ — bản vẽ WufCimq4… Q2, chủ dự án chốt 08/12/2026:
 * "ghi thêm cùng ngày · lệnh · công đoạn · tổ · ca thì cộng vào phiếu đã có — một ngày
 * một tờ; giờ công ghi một chỗ, không lo cộng trùng". Thuần, có test.
 *
 * Đo 08/12/2026: 21 phiếu tự gõ có 4 nhóm trùng khoá = 16 phiếu (lẽ ra 4) — ngày 02/12
 * Tổ Phôi 5 phiếu, Tổ Hàn 3 phiếu của CÙNG một lệnh, gõ cách nhau vài phút.
 *
 * MỘT hàm chọn phiếu đích cho cả hai phía: máy chủ (`entriesService.record`) cộng dòng
 * vào đúng phiếu mà màn Ghi sản lượng vừa nói "sẽ cộng vào". Hai nơi tự chọn là có ngày
 * màn hứa một phiếu, sổ ghi vào phiếu khác.
 *
 * Luật:
 *  - Khoá = ngày ghi sổ · lệnh · công đoạn · tổ · ca (ca trống khớp ca trống).
 *  - Phiếu NHẬP BÙ từ Excel (0301) không nhận dòng gõ tay và lượt nhập bù không cộng vào
 *    phiếu nào: số nhập bù phải tách được khỏi số ghi hằng ngày.
 *  - Chỉ phiếu đã vào sổ (`da_xac_nhan`). Phiếu đời cũ còn nháp / bị trả thì đứng riêng.
 *  - Nhiều phiếu cùng khoá (phiếu lập trước 08/12): cộng vào phiếu LẬP SỚM NHẤT. Phiếu cũ
 *    không tự gộp lại — gộp là sửa sổ đã ghi, việc đó không ai yêu cầu.
 *  - Mỗi lượt ghi thêm là DÒNG MỚI của phiếu (không cộng vào số của dòng cũ): dòng nào
 *    ghi lúc nào, ai ghi vẫn tách được.
 *  - GIỜ CÔNG là của phiếu, ghi một chỗ: phiếu chưa có thì nhận số vừa gõ; phiếu đã có
 *    mà gõ số KHÁC thì giữ số của phiếu và nói ra — không đè, không cộng (cộng là đúng
 *    lỗi chép cả ca lên từng lượt của sổ Excel). Muốn đổi thì sửa ở trang phiếu.
 */

export type PhieuSan = {
  id: string
  doc_no: string
  lsx_id: string
  stage: string
  team_id: string | null
  entry_date: string
  shift: number | null
  status: string
  nhap_bu: boolean
  worker_count: number | null
  hours_per_worker: number | null
  note: string | null
  created_at: string
  /** Số dòng phiếu đang có — chỉ để màn nói "đã có n dòng"; máy chủ không cần. */
  lines?: number
}

export type KhoaPhieu = Pick<
  PhieuSan,
  'lsx_id' | 'stage' | 'team_id' | 'entry_date' | 'shift'
>

type GioCong = Pick<PhieuSan, 'worker_count' | 'hours_per_worker'>

/** Phiếu này có nhận dòng ghi thêm không. */
export const nhanGhiThem = (p: Pick<PhieuSan, 'status' | 'nhap_bu'>): boolean =>
  p.status === 'da_xac_nhan' && !p.nhap_bu

const cungKhoa = (p: KhoaPhieu, k: KhoaPhieu) =>
  p.lsx_id === k.lsx_id &&
  p.stage === k.stage &&
  (p.team_id ?? null) === (k.team_id ?? null) &&
  p.entry_date === k.entry_date &&
  (p.shift ?? null) === (k.shift ?? null)

/** Phiếu mà lượt ghi mang khoá `k` sẽ cộng vào — `null` = lập phiếu mới. */
export function timPhieuCong(ds: readonly PhieuSan[], k: KhoaPhieu): PhieuSan | null {
  let dich: PhieuSan | null = null
  for (const p of ds) {
    if (!nhanGhiThem(p) || !cungKhoa(p, k)) continue
    if (
      !dich ||
      p.created_at < dich.created_at ||
      (p.created_at === dich.created_at && p.doc_no < dich.doc_no)
    )
      dich = p
  }
  return dich
}

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const coDu = (c: GioCong) => c.worker_count != null && c.hours_per_worker != null
const trong = (c: GioCong) => c.worker_count == null && c.hours_per_worker == null

/** "2 CN × 3,5 giờ = 7 giờ công" — thiếu vế nào ghi "?" vế đó; trống cả hai → ''. */
export function cauGioCong(c: GioCong): string {
  if (trong(c)) return ''
  const w = c.worker_count
  const h = c.hours_per_worker
  const dau = `${w == null ? '?' : so(w)} CN × ${h == null ? '?' : so(h)} giờ`
  return w != null && h != null
    ? `${dau} = ${so(Math.round(w * h * 100) / 100)} giờ công`
    : dau
}

/**
 * Giờ công của phiếu sau một lượt ghi thêm.
 *  - `ghi`: hai ô phải ghi lên phiếu (`null` = không đụng).
 *  - `lech`: câu nói cho người ghi khi số vừa gõ KHÔNG được nhận.
 */
export function gopGioCong(
  phieu: GioCong & { doc_no: string },
  go: GioCong,
): { ghi: GioCong | null; lech: string | null } {
  if (trong(go)) return { ghi: null, lech: null }
  if (coDu(phieu)) {
    const khac =
      (go.worker_count != null && go.worker_count !== phieu.worker_count) ||
      (go.hours_per_worker != null && go.hours_per_worker !== phieu.hours_per_worker)
    return {
      ghi: null,
      lech: khac
        ? `Giờ công vừa gõ (${cauGioCong(go)}) KHÔNG ghi vào: phiếu ${phieu.doc_no} đã có ${cauGioCong(phieu)}. Tổ làm thêm người / thêm giờ thì sửa giờ công ở trang phiếu`
        : null,
    }
  }
  // Phiếu chưa đủ giờ công → nhận ô vừa gõ, ô không gõ giữ của phiếu.
  const ghi = {
    worker_count: go.worker_count ?? phieu.worker_count,
    hours_per_worker: go.hours_per_worker ?? phieu.hours_per_worker,
  }
  const doi =
    ghi.worker_count !== phieu.worker_count ||
    ghi.hours_per_worker !== phieu.hours_per_worker
  return { ghi: doi ? ghi : null, lech: null }
}

/** Trần của cột `note` (schema `entriesRecordSchema`). */
const GHI_CHU_MAX = 500

/**
 * Ghi chú cả phiếu sau một lượt ghi thêm — nối sau ghi chú đang có bằng " · ".
 * `null` = không đổi (không gõ gì, hoặc câu vừa gõ đã nằm trong ghi chú).
 */
export function gopGhiChu(co: string | null, them: string | null): string | null {
  const moi = (them ?? '').trim()
  if (!moi) return null
  const cu = (co ?? '').trim()
  if (!cu) return moi.slice(0, GHI_CHU_MAX)
  if (cu.toLowerCase().includes(moi.toLowerCase())) return null
  return `${cu} · ${moi}`.slice(0, GHI_CHU_MAX)
}
