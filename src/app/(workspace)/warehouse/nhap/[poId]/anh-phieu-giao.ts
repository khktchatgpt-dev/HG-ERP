import { api } from '@/lib/api'
import { maxBytesFor } from '@/lib/file-limits'
import { extensionIssue } from '@/lib/file-signature'
import { sha256Hex } from '@/lib/upload'
import { downscaleImage } from '@/lib/image-downscale'
import { tenAnhPhieuGiao } from '@/lib/anh-phieu-giao'

/**
 * ĐÍNH ẢNH PHIẾU GIAO NCC vào ĐƠN MUA (B4 kế hoạch nhận hàng, 06/12/2026).
 *
 * Gắn vào đơn (`purchase_order`, loại `delivery_note`) chứ không vào phiếu kho:
 * sổ tệp chưa có cột phiếu kho, và chỗ Cung ứng / kế toán tìm là hồ sơ đơn. Tên
 * tệp mở đầu bằng mã phiếu (`tenAnhPhieuGiao`) — trang đơn nối ảnh với đúng lần
 * nhận bằng tiền tố đó.
 *
 * Chạy SAU khi phiếu đã ghi sổ; trả số ảnh lỗi để màn nói thật, không ném — phiếu
 * đã thành, ném lỗi là mời bấm Ghi sổ lần hai.
 */
export async function taiAnhPhieuGiao(
  poId: string,
  docCode: string,
  files: File[],
): Promise<number> {
  let loi = 0
  for (const goc of files) {
    try {
      const file = goc.type.startsWith('image/') ? await downscaleImage(goc) : goc
      const filename = tenAnhPhieuGiao(docCode, goc.name)
      if (extensionIssue(filename) || file.size > maxBytesFor('delivery_note')) {
        loi++
        continue
      }
      const init = await api<{ fileId: string; uploadUrl: string }>('/api/files', {
        method: 'POST',
        body: {
          filename,
          mime_type: file.type,
          size_bytes: file.size,
          bucket: 'attachments',
          doc_type: 'delivery_note',
          parent: { kind: 'purchase_order', id: poId },
        },
      })
      const put = await fetch(init.uploadUrl, {
        method: 'PUT',
        headers: { 'content-type': file.type },
        body: file,
      })
      if (!put.ok) throw new Error(`upload ${put.status}`)
      await api(`/api/files/${init.fileId}/finalize`, {
        method: 'POST',
        body: { checksum: await sha256Hex(file) },
      })
    } catch {
      loi++
    }
  }
  return loi
}
