import { NextResponse } from 'next/server'
import { handle, parseJson } from '@/server/http'
import { authService } from '@/modules/core/auth/auth.service'
import { suaPhieuService } from '@/modules/dept/warehouse/sua-phieu.service'
import { docThongTinXuatSchema } from '@/modules/dept/warehouse/warehouse.schema'

type Params = { params: Promise<{ id: string }> }

/**
 * SỬA THÔNG TIN PHIẾU XUẤT TẠI CHỖ (12/12/2026): nơi nhận, người lấy, ghi chú. Không
 * đổi tồn, không đổi giá; ghi một dòng lịch sử sửa (0317). Không sinh phiếu đảo.
 */
export const PUT = handle(async (req: Request, { params }: Params) => {
  const user = await authService.requireUser()
  const { id } = await params
  const body = await parseJson(req, docThongTinXuatSchema)
  return NextResponse.json(await suaPhieuService.suaThongTinXuat(user, id, body))
})
