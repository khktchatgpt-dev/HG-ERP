import { NextResponse } from 'next/server'
import { z } from 'zod'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { stockService } from '@/modules/dept/warehouse/stock.service'
import {
  docAdjustNgoaiSchema,
  docAdjustSchema,
} from '@/modules/dept/warehouse/warehouse.schema'

type Params = { params: Promise<{ id: string }> }

/**
 * ĐIỀU CHỈNH CHÊNH LỆCH PHIẾU NHẬP ĐÃ GHI SỔ (02/10/2026, phương án C) — hàng đã
 * dùng nên không đảo được: ghi PNK bổ sung / PXK điều chỉnh đúng phần lệch.
 *
 * Hai dạng body: dòng theo `po_line_id` (phiếu nhập theo đơn mua) hoặc theo
 * `material_id` (phiếu nhập NGOÀI ĐƠN — 04/12/2026).
 */
export const POST = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const input = await parseJson(req, z.union([docAdjustSchema, docAdjustNgoaiSchema]))
  if ('material_id' in input.lines[0]) {
    return NextResponse.json(
      await stockService.dieuChinhPhieuNhapNgoai(user, id, {
        lines: input.lines as { material_id: string; qty: number }[],
        reason: input.reason,
      }),
    )
  }
  return NextResponse.json(
    await stockService.dieuChinhPhieuNhap(user, id, {
      lines: input.lines as { po_line_id: string; qty: number }[],
      reason: input.reason,
    }),
  )
})
