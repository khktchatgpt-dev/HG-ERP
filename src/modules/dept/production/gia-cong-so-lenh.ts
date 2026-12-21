import {
  phieuDatTheoNgay,
  soCua,
  soTheoPhuongAn,
  xuongTheoPhuongAn,
} from '@/lib/gia-cong-so'
import {
  GC_RONG,
  giaCongVaoO,
  type DongLenhSo,
  type GiaCongVaoO,
  type ThanhPhanSo,
} from '@/lib/gia-cong-vao-so'
import { khoang, type StageRef } from '@/lib/lam-ngoai'
import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import { giaCongRepo } from './gia-cong.repo'

/**
 * Số phiếu gia công (0324) của MỘT lệnh quy về ô sổ (thành phần × công đoạn):
 * đạt vào "đã làm" (3a), giao / nhận của xưởng vào bảng phiếu giao tổ + ở điểm (3b).
 * Đọc hỏng (bảng chưa có, mạng) → rỗng + log: sổ tổ vẫn bày, chỉ thiếu phần gia công.
 */
export async function giaCongCuaLenh(
  lsxId: string,
  ctx: { stages: StageRef[]; lines: DongLenhSo[]; comps: ThanhPhanSo[] },
): Promise<GiaCongVaoO> {
  try {
    const plans = await giaCongRepo.plansOfLsx(lsxId)
    if (!plans.length) return GC_RONG
    const lines = await giaCongRepo.linesForPlans(plans.map((p) => p.id))
    const so = soTheoPhuongAn(lines)
    const xuong = xuongTheoPhuongAn(lines)
    const vao = giaCongVaoO(
      plans.map((p) => {
        const s = soCua(so, p.id)
        const x = xuong.get(p.id)
        return {
          product_code: p.product_code,
          cluster_name: p.cluster_name,
          stages: khoang(ctx.stages, p.stage_from, p.stage_to),
          dat: s.dat,
          giao_xuong: x?.giao_xuong ?? 0,
          ve_xuong: x?.ve_xuong ?? 0,
          o_diem: Math.max(0, s.o_diem),
          dat_ngay: x?.dat_ngay ?? {},
        }
      }),
      ctx.lines,
      ctx.comps,
      DEFAULT_ASSEMBLY_NAME,
      ctx.stages.map((s) => s.code),
    )
    return {
      ...vao,
      phieu_dat_ngay: phieuDatTheoNgay(lines, new Set(plans.map((p) => p.id))),
    }
  } catch (e) {
    console.error('giaCongCuaLenh', lsxId, e)
    return GC_RONG
  }
}
