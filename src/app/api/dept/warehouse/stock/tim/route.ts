import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseQuery } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stockRepo } from '@/modules/dept/warehouse/stock.repo'
import { bacKhop } from '@/lib/search-text'

const query = z.object({ q: z.string().trim().min(1).max(100) })

/**
 * Tìm vật tư KÈM TỒN trong cả danh mục — đường lùi của ô "+ Thêm dòng" ở màn
 * Xuất hàng, chỉ gọi khi không mã còn tồn (đã nạp sẵn) nào khớp. Một lượt trả
 * luôn tồn dùng được nên chọn xong không phải tra tồn lần hai. Cùng tư thế với
 * `stock/ton`: đọc view `warehouse_stock`, mọi người đăng nhập đều xem được.
 */
export const GET = handle(async (req: Request) => {
  await authService.requireUser()
  const { q } = parseQuery(new URL(req.url), query)
  // Xếp theo ĐỘ KHỚP rồi mới cắt 20 (09/12/2026: gõ "phi 6 đặc" thì NH-1070 "phi 6
  // đặc" đứng thứ 4 sau Ty sắt, Thép ống — các mã khớp rời từng chữ mà tồn nhiều
  // hơn). Cùng bậc giữ thứ tự cũ: còn tồn nhiều trước.
  const rows = (await stockRepo.tim(q, 300))
    .map((r, i) => ({ r, i, b: bacKhop(r.code, r.name ?? '', q) }))
    .sort((a, b) => a.b - b.b || a.i - b.i)
    .slice(0, 20)
    .map((x) => x.r)
  return NextResponse.json({ rows })
})
