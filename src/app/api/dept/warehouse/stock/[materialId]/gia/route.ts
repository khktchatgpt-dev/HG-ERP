import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { giaTriTonService } from '@/modules/dept/warehouse/gia-tri-ton.service'
import { suaGiaSchema } from '@/modules/dept/warehouse/gia.schema'

const params = z.object({ materialId: z.string().uuid() })

/**
 * GIÁ CỦA MỘT MÃ (giá trị tồn B2, 0309) — khung mã của Tồn kho.
 * GET: dòng nhập + sửa được không + nhật ký. POST: đổi giá một dòng nhập.
 * Quyền (trưởng kho / Kế toán trưởng) và khoá kỳ kiểm ở service.
 */
export const GET = handle(
  async (_req: Request, ctx: { params: Promise<{ materialId: string }> }) => {
    const user = await authService.requireUser()
    const { materialId } = params.parse(await ctx.params)
    return NextResponse.json(await giaTriTonService.chiTietGia(user, materialId))
  },
)

export const POST = handle(
  async (req: Request, ctx: { params: Promise<{ materialId: string }> }) => {
    const user = await authService.requireUser()
    params.parse(await ctx.params)
    const body = await parseJson(req, suaGiaSchema)
    return NextResponse.json(await giaTriTonService.suaGia(user, body))
  },
)
