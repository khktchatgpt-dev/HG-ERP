import type { User } from '@/modules/core/users/users.repo'
import { canEnterWorkspace } from '@/workspaces/access'
import { todayVn } from '@/lib/date-vn'
import { kyThang } from '@/lib/kho-nxt'
import { giaPhieu, giaThang, type GiaPhieu, type GiaThang } from '@/lib/kho-gia-phieu'
import { nxtRepo } from './nxt.repo'
import { docsRepo } from './stock.repo'

/**
 * Giá của một phiếu kho (B1, 07/12/2026) — nạp sổ + bản chốt rồi gọi luật thuần
 * `lib/kho-gia-phieu`. Chỉ đọc; không ghi giá vào phiếu.
 *
 * Q3: ai vào được khu Kho thì thấy giá (Kế toán vào qua `workspace.view.warehouse`,
 * cùng luật với Báo cáo tháng). Người khác nhận `null` — bản in không cột tiền.
 */
export const giaPhieuService = {
  async cuaPhieu(
    user: User,
    doc: { id: string; doc_date: string; reversal_of_doc_id: string | null },
  ): Promise<GiaPhieu | null> {
    if (!(await canEnterWorkspace(user, 'warehouse'))) return null
    const thang = doc.doc_date.slice(0, 7)
    const goc = doc.reversal_of_doc_id
      ? await docsRepo.findById(doc.reversal_of_doc_id)
      : null
    const thangGoc = goc?.doc_date ? goc.doc_date.slice(0, 7) : null
    const [dong, daChot] = await Promise.all([
      // Mọi dòng sổ tới hết tháng của phiếu — cần lịch sử cho tồn đầu (cùng luật Báo cáo tháng).
      nxtRepo.dongSoDen(kyThang(`${thang}-01`).den),
      nxtRepo.kyDaChot(),
    ])
    const homNay = todayVn()
    const can = [...new Set([thang, thangGoc].filter((t): t is string => !!t))]
    const chot = new Map<string, Map<string, number | null>>()
    await Promise.all(
      can.map(async (t) => {
        const ky = daChot.find((k) => k.thang === t)
        if (!ky) return
        const rows = await nxtRepo.banChot(ky.id)
        chot.set(
          t,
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
    const bq = (t: string) => {
      let g = nho.get(t)
      if (!g) {
        g = giaThang(dong, t, homNay, chot.get(t) ?? null)
        nho.set(t, g)
      }
      return g
    }
    return giaPhieu({ dong, docId: doc.id, bq, thangGoc })
  },
}
