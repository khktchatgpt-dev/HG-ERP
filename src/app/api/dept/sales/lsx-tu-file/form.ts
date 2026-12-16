import { BadRequest } from '@/server/http'
import { formatBytes, maxBytesFor } from '@/modules/core/files/files.schema'

/** Multipart chung của hai nhịp: file .xlsx + trường JSON `data` (tuỳ chọn). */
export async function readXlsxForm(
  req: Request,
): Promise<{ buffer: Buffer; name: string; data: unknown }> {
  const form = await req.formData()
  const file = form.get('file')
  if (!(file instanceof File)) throw BadRequest('Thiếu file')
  const max = maxBytesFor(null)
  if (file.size > max)
    throw BadRequest(`File ${formatBytes(file.size)} vượt giới hạn ${formatBytes(max)}`)
  if (!/\.xlsx$/i.test(file.name))
    throw BadRequest(
      'Chỉ nhận file .xlsx — file .xls đời cũ: mở bằng Excel, lưu lại thành .xlsx',
    )
  const raw = form.get('data')
  let data: unknown = null
  if (typeof raw === 'string' && raw) {
    try {
      data = JSON.parse(raw)
    } catch {
      throw BadRequest('Dữ liệu gửi kèm hỏng')
    }
  }
  return { buffer: Buffer.from(await file.arrayBuffer()), name: file.name, data }
}
