import type { User } from '@/modules/core/users/users.repo'
import { canEnterWorkspace } from '@/workspaces/access'
import { todayVn } from '@/lib/date-vn'
import { kyThang, type DongSo } from '@/lib/kho-nxt'
import {
  giaPhieu,
  giaThang,
  nhanNguonGia,
  type GiaPhieu,
  type GiaThang,
} from '@/lib/kho-gia-phieu'
import { nxtRepo } from './nxt.repo'

/**
 * Giá của phiếu kho (B1–B3, 07/12/2026) — nạp sổ + bản chốt rồi gọi luật thuần
 * `lib/kho-gia-phieu`. Chỉ đọc; không ghi giá vào phiếu. Phiếu in, trang phiếu
 * và hai sổ phiếu đều đi qua `boGia` — một nguồn số.
 *
 * Q3: ai vào được khu Kho thì thấy giá (Kế toán vào qua `workspace.view.warehouse`,
 * cùng luật với Báo cáo tháng). Người khác nhận `null` — không cột tiền.
 */

/** Bộ tính giá dùng lại cho nhiều phiếu: sổ + bản chốt nạp MỘT lần. */
export type BoGia = {
  cua: (docId: string, gocId?: string | null) => GiaPhieu
  /** Bình quân của một tháng (`YYYY-MM`) — câu "tạm tính đến …" của sổ. */
  thang: (t: string) => GiaThang
}

/** Nạp mọi dòng sổ tới hết ngày `den` + bản chốt các tháng đã chốt. */
async function boGia(den: string): Promise<BoGia> {
  const [dong, daChot] = await Promise.all([nxtRepo.dongSoDen(den), nxtRepo.kyDaChot()])
  const homNay = todayVn()
  // Bản chốt mọi tháng đã chốt tới `den` (thường rất ít — chốt từ 11/2026).
  const chot = new Map<string, Map<string, number | null>>()
  await Promise.all(
    daChot
      .filter((k) => k.thang <= den.slice(0, 7))
      .map(async (k) => {
        const rows = await nxtRepo.banChot(k.id)
        chot.set(
          k.thang,
          new Map(
            rows.map((r) => [
              r.material_id,
              r.don_gia == null ? null : Number(r.don_gia),
            ]),
          ),
        )
      }),
  )
  const nho = new Map<string, GiaThang>()
  const thang = (t: string) => {
    let g = nho.get(t)
    if (!g) {
      g = giaThang(dong, t, homNay, chot.get(t) ?? null)
      nho.set(t, g)
    }
    return g
  }
  // Dòng theo phiếu + ngày của phiếu — tra tháng phiếu GỐC khi phiếu là phiếu đảo.
  const theoPhieu = new Map<string, DongSo[]>()
  for (const d of dong) {
    if (!d.doc_id) continue
    const ds = theoPhieu.get(d.doc_id)
    if (ds) ds.push(d)
    else theoPhieu.set(d.doc_id, [d])
  }
  return {
    thang,
    cua: (docId, gocId) =>
      giaPhieu({
        dong: theoPhieu.get(docId) ?? [],
        docId,
        bq: thang,
        thangGoc: gocId ? (theoPhieu.get(gocId)?.[0]?.ngay.slice(0, 7) ?? null) : null,
      }),
  }
}

export const giaPhieuService = {
  async cuaPhieu(
    user: User,
    doc: { id: string; doc_date: string; reversal_of_doc_id: string | null },
  ): Promise<GiaPhieu | null> {
    if (!(await canEnterWorkspace(user, 'warehouse'))) return null
    // Mọi dòng sổ tới hết tháng của phiếu — cần lịch sử cho tồn đầu (cùng luật Báo cáo tháng).
    const bo = await boGia(kyThang(doc.doc_date.slice(0, 10)).den)
    return bo.cua(doc.id, doc.reversal_of_doc_id)
  },

  /** Bộ tính giá cho cả một sổ (nhiều phiếu) tới hết ngày `den`; null = không được xem giá. */
  async choSo(user: User, den: string): Promise<BoGia | null> {
    if (!(await canEnterWorkspace(user, 'warehouse'))) return null
    return boGia(den)
  },
}

/** Câu nguồn giá của sổ xuất một tháng: "Bình quân T12/2026 · tạm tính đến 07/12". */
export function nguonGiaThang(g: GiaThang): string {
  return nhanNguonGia(
    g.chot
      ? { kieu: 'chot', thang: g.thang }
      : { kieu: 'tam_tinh', thang: g.thang, den: g.den },
  )
}
