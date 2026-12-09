import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { suaPhieuService } from '@/modules/dept/warehouse/sua-phieu.service'
import { docSuaSoLuongSchema } from '@/modules/dept/warehouse/warehouse.schema'

type Params = { params: Promise<{ id: string }> }

/**
 * SỬA SỐ LƯỢNG PHIẾU NHẬP TẠI CHỖ (09/12/2026): đổi số trên chính dòng sổ của
 * phiếu, ghi một dòng lịch sử sửa (0317). Không sinh phiếu đảo / điều chỉnh.
 */
export const PUT = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const body = await parseJson(req, docSuaSoLuongSchema)
  return NextResponse.json(await suaPhieuService.suaSoLuong(user, id, body))
})
