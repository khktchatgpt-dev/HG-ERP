import { soTheoPhuongAn } from '@/lib/gia-cong-so'
import {
  datVaoSo,
  type DongLenhSo,
  type OSo,
  type ThanhPhanSo,
} from '@/lib/gia-cong-vao-so'
import { khoang, type StageRef } from '@/lib/lam-ngoai'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import { giaCongRepo } from './gia-cong.repo'

/**
 * Đạt của phiếu gia công (0324) quy về ô sổ (thành phần × công đoạn) của MỘT lệnh —
 * `entriesService.summary` cộng vào "đã làm" như sổ gia công cũ (0171), nên Hồ sơ lệnh
 * và Ghi sản lượng đọc cùng một số (B2 bước 3a). Đọc hỏng (bảng chưa có, mạng) → [] +
 * log: sổ tổ vẫn bày, chỉ thiếu phần gia công.
 */
export async function datGiaCongCuaLenh(
  lsxId: string,
  ctx: { stages: StageRef[]; lines: DongLenhSo[]; comps: ThanhPhanSo[] },
): Promise<OSo[]> {
  try {
    const plans = await giaCongRepo.plansOfLsx(lsxId)
    if (!plans.length) return []
    const so = soTheoPhuongAn(await giaCongRepo.linesForPlans(plans.map((p) => p.id)))
    return datVaoSo(
      plans.map((p) => ({
        product_code: p.product_code,
        cluster_name: p.cluster_name,
        stages: khoang(ctx.stages, p.stage_from, p.stage_to),
        dat: so.get(p.id)?.dat ?? 0,
      })),
      ctx.lines,
      ctx.comps,
      DEFAULT_ASSEMBLY_NAME,
    )
  } catch (e) {
    console.error('datGiaCongCuaLenh', lsxId, e)
    return []
  }
}
