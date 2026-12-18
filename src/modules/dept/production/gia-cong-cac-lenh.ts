import type { GiaCongVaoO } from '@/lib/gia-cong-vao-so'
import { entriesService } from './entries.service'
import { giaCongRepo } from './gia-cong.repo'

/**
 * Số phiếu gia công quy về ô cho NHIỀU lệnh (màn đọc sổ trực tiếp: Ghi sản lượng, Giao
 * nhận, Báo cáo, Sổ công đoạn). Chỉ lệnh có phương án mới tải ngữ cảnh. Lỗi → bỏ qua
 * (log): màn vẫn bày số tổ, chỉ thiếu phần gia công.
 */
export async function giaCongCacLenh(ids: string[]): Promise<Map<string, GiaCongVaoO>> {
  const out = new Map<string, GiaCongVaoO>()
  try {
    const co = await giaCongRepo.lsxCoPhuongAn(ids)
    const ds = await Promise.all(co.map((id) => entriesService.giaCong(id)))
    co.forEach((id, i) => out.set(id, ds[i]))
  } catch (e) {
    console.error('giaCongCacLenh', e)
  }
  return out
}
