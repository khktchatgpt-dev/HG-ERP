import { entriesRepo } from './entries.repo'
import { entryDocsRepo } from './entry-docs.repo'
import { entryEditLogRepo } from './entry-edit-log.repo'
import { entryDocLogRepo } from './entry-doc-log.repo'
import { productionRepo } from './production.repo'
import type { User } from '@/modules/core/users/users.repo'
import { vnTodayIso } from '@/lib/local-date'
import { gomPhieu, kyXem, type PdgRow } from '@/lib/phieu-da-ghi'
import { countLevelOf, resolveStageConfigs, type CountLevel } from '@/lib/stage-config'

/**
 * PHIẾU ĐÃ GHI — danh sách phiếu báo sản lượng của một KỲ (bản vẽ duyệt 08/12/2026
 * https://claude.ai/artifact/WufCimq4WxjUSDFPrzMqUX, Artboard B, Bước 3).
 *
 * Trả lời: "phiếu nào đã ghi, ai ghi, phiếu nào cần sửa?". Bốn nơi xem phiếu trước đó
 * (Sổ theo ngày, Sổ ngày & chốt sổ, tab Phiếu của Hồ sơ lệnh, Ghi sản lượng) không nơi
 * nào tìm được qua nhiều ngày.
 *
 * Chỉ ĐỌC. Service trả mọi phiếu của kỳ; lọc lệnh / công đoạn / tổ / người ghi / ô tìm
 * + bốn tab chạy ở trình duyệt bằng `lib/phieu-da-ghi` — route Excel gọi CÙNG hàm lọc
 * đó, nên số trên tab, số hàng bảng bày và số hàng file tải về là một.
 */
export type PhieuDaGhiPayload = {
  /** Hôm nay theo giờ VN — client không đọc đồng hồ. */
  today: string
  tu: string
  den: string
  /** Kỳ xin dài hơn trần (92 ngày) nên đã cắt đầu. */
  cat: boolean
  rows: PdgRow[]
  /** Công đoạn theo lộ trình + bậc đếm (chân bảng chỉ cộng Đạt khi cùng bậc). */
  stages: { code: string; label: string; level: CountLevel }[]
  /** Lúc đọc số, giờ VN — "16:40 · 07/12/2026". */
  cap_nhat: string
}

const gioVn = () => {
  const d = new Date(Date.now() + 7 * 3_600_000).toISOString()
  return `${d.slice(11, 16)} · ${d.slice(0, 10).split('-').reverse().join('/')}`
}

export const phieuDaGhiService = {
  async load(
    _user: User,
    q: { tu?: string | null; den?: string | null },
  ): Promise<PhieuDaGhiPayload> {
    const today = vnTodayIso()
    const { tu, den, cat } = kyXem(q, today)

    // Bốn lượt đọc không cần nhau — chạy song song.
    const [docs, lines, edited, stagesCat] = await Promise.all([
      entryDocsRepo.listJoinedRange(tu, den),
      entriesRepo.listPhieuLines(tu, den),
      entryEditLogRepo.entryIdsInRange(tu, den),
      productionRepo.listStages(),
    ])
    const cfg = resolveStageConfigs(stagesCat)
    // Phiếu đã sửa ở trang phiếu (đầu phiếu, xoá dòng — 0312): cần id phiếu nên đi sau.
    const editedDocs = await entryDocLogRepo.docIdsIn(docs.map((d) => d.id))

    return {
      today,
      tu,
      den,
      cat,
      rows: gomPhieu(docs, lines, edited, editedDocs),
      stages: stagesCat.map((s) => ({
        code: s.code,
        label: s.label,
        level: countLevelOf(cfg, s.code),
      })),
      cap_nhat: gioVn(),
    }
  },
}
