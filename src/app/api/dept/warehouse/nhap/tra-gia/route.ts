import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stockRepo } from '@/modules/dept/warehouse/stock.repo'
import { materialsRepo } from '@/modules/dept/warehouse/warehouse.repo'

const tach = (s: string | undefined) =>
  (s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)

const query = z
  .object({
    /** Mã đã chọn ở ô tìm (uuid, cách nhau dấu phẩy). */
    ids: z.string().optional().transform(tach).pipe(z.array(z.string().uuid()).max(200)),
    /** Mã vật tư dán từ Excel. */
    codes: z
      .string()
      .optional()
      .transform(tach)
      .pipe(z.array(z.string().max(60)).max(200)),
  })
  .refine((q) => q.ids.length + q.codes.length > 0, { message: 'Thiếu ids hoặc codes' })

/**
 * TRA CHO FORM NHẬN NGOÀI ĐƠN (30/11/2026): vật tư (khi dán theo mã) + tồn nay +
 * giá lần nhập gần nhất — một lượt, để thêm dòng / dán Excel tự điền đơn giá.
 * Ai đăng nhập cũng đọc được như `/stock/ton`; ghi sổ vẫn qua quyền kho.
 */
export const GET = handle(async (req: Request) => {
  await authService.requireUser()
  const { ids, codes } = parseQuery(new URL(req.url), query)
  const theoMa = codes.length ? await materialsRepo.findByCodes(codes) : []
  const tatCa = [...new Set([...ids, ...theoMa.map((m) => m.id)])]
  const [ton, gia] = await Promise.all([
    stockRepo.byIds(tatCa),
    stockRepo.giaNhapGanNhat(tatCa),
  ])
  const tonOf = new Map(ton.map((t) => [t.material_id, t.on_hand]))
  return NextResponse.json({
    materials: theoMa.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      unit: m.unit,
    })),
    rows: tatCa.map((id) => ({
      material_id: id,
      on_hand: tonOf.get(id) ?? 0,
      gia_truoc: gia.get(id)?.gia ?? null,
      gia_truoc_ngay: gia.get(id)?.ngay ?? null,
    })),
  })
})
