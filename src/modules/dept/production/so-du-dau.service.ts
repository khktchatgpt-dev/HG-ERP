import { db } from '@/server/db'
import {
  canhSoDuDau,
  ngayApDungHopLe,
  phieuSoDuDau,
  soTruocNgay,
  type SoDuComp,
} from '@/lib/so-du-dau'
import type { Counting } from '@/lib/stage-config'
import type { TransferDocLike, TransferLineLike } from '@/lib/wip-numbers'

/**
 * Cầu từ DB vào `lib/so-du-dau` — GĐ1·1 đặc tả WIP-TRF-01 (10/12/2026).
 *
 * Ngày áp dụng ở `settings.pgt_ngay_ap_dung` (YYYY-MM-DD). Chưa đặt → mọi màn
 * tính tồn như cũ (suy từ sổ công đoạn sau). Đặt rồi → mọi màn tính tồn theo
 * phiếu + số dư đầu: Hồ sơ lệnh, Giao nhận, Ghi sản lượng, Báo cáo cùng một số.
 */
export const SO_DU_KEY = 'pgt_ngay_ap_dung'

export async function ngayApDungPgt(): Promise<string | null> {
  // Đọc hỏng thì như chưa bật — màn vẫn mở được, số như cũ.
  try {
    const { data, error } = await db()
      .from('settings')
      .select('value')
      .eq('key', SO_DU_KEY)
      .maybeSingle()
    if (error) return null
    return ngayApDungHopLe((data as { value: unknown } | null)?.value)
  } catch {
    return null
  }
}

type CoLenh = { production_order_id: string }

/**
 * Phiếu số dư đầu cho MỘT HAY NHIỀU lệnh, từ dữ liệu người gọi đã tải (không
 * đọc DB lần hai). Trả mảng rỗng khi `cutoff` null. Gộp vào `transferTotals`:
 *   transferTotals([...docs, ...sd.docs], [...lines, ...sd.lines])
 */
export function phieuSoDuTuDuLieu<C extends SoDuComp & CoLenh>(v: {
  cutoff: string | null
  lines: ({ id: string; qty: number } & CoLenh)[]
  components: C[]
  jobs: ({
    production_order_line_id: string
    stage: string
    seq: number
  } & Partial<CoLenh>)[]
  entries: ({
    component_id: string
    stage: string
    qty: number
    defect_qty?: number | null
    rework_qty?: number | null
    entry_date: string
  } & Partial<CoLenh>)[]
  counting: Counting
}): { docs: TransferDocLike[]; lines: TransferLineLike[] } {
  const docs: TransferDocLike[] = []
  const lines: TransferLineLike[] = []
  if (!v.cutoff) return { docs, lines }
  const planned = new Map<string, string[]>()
  for (const j of [...v.jobs].sort((a, b) => a.seq - b.seq)) {
    planned.set(j.production_order_line_id, [
      ...(planned.get(j.production_order_line_id) ?? []),
      j.stage,
    ])
  }
  // Khoá theo id dòng / id chi tiết là duy nhất toàn hệ — gộp nhiều lệnh một lượt.
  const { usedBefore, doneAll } = soTruocNgay(v.entries, v.cutoff)
  const lsxIds = [...new Set(v.lines.map((l) => l.production_order_id))]
  for (const lsxId of lsxIds) {
    const canh = canhSoDuDau({
      lines: v.lines.filter((l) => l.production_order_id === lsxId),
      components: v.components.filter((c) => c.production_order_id === lsxId),
      planned,
      counting: v.counting,
      usedBefore,
      doneAll,
    })
    const p = phieuSoDuDau(lsxId, canh)
    docs.push(...p.docs)
    lines.push(...p.lines)
  }
  return { docs, lines }
}
