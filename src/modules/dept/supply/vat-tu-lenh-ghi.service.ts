import { BadRequest, Conflict, Forbidden, NotFound } from '@/server/http'
import { gioGonVn } from '@/lib/bang-ke-mua-sua'
import { duocXoaGhiLenh } from '@/lib/vat-tu-ghi-lenh'
import type { User } from '@/modules/core/users/users.repo'
import { bangKeMuaRepo } from './bang-ke-mua.repo'
import { duocSuaBangKe } from './bang-ke-mua.service'
import { vatTuLenhGhiRepo } from './vat-tu-lenh-ghi.repo'
import type { ThemGhiLenhInput } from './vat-tu-lenh-ghi.schema'
import { vatTuLenhRepo } from './vat-tu-lenh.repo'

/**
 * GHI CHÚ / dấu "KHÔNG PHẢI ĐẶT" theo (lệnh × vật tư) — bản vẽ 7 bước B4, bảng 0332.
 *
 * Ai ghi: người soạn được đơn mua của Cung ứng (cùng quyền sửa bảng kê mua) — phòng khác
 * chỉ xem. Ghi chú: người ghi (hoặc quản trị) mới xoá được. Dấu "không phải đặt": ai có
 * quyền ghi cũng bỏ được, và lượt bỏ để lại MỘT ghi chú nói ai bỏ, lý do cũ là gì — bảng
 * không có cột "đã bỏ", vết nằm ngay trong dòng ghi chú của vật tư.
 */

/** Bấm xoá thứ người khác vừa xoá trước (ghi chú hoặc dấu) — màn tự tải lại sau câu này. */
const DA_XOA = 'Mục này vừa được người khác xoá trước.'

async function gacGhi(user: User, lsxId: string) {
  if (!(await duocSuaBangKe(user)))
    throw Forbidden('Chỉ người soạn đơn mua của Cung ứng mới ghi chú được ở đây')
  const lenh = (await vatTuLenhRepo.lenhTheoId([lsxId]))[0]
  if (!lenh || lenh.status === 'cancelled') throw NotFound('Không có lệnh này')
  return lenh
}

export const vatTuLenhGhiService = {
  async them(
    user: User,
    lsxId: string,
    input: ThemGhiLenhInput,
  ): Promise<{ id: string }> {
    await gacGhi(user, lsxId)
    const kq = await vatTuLenhGhiRepo.them({
      production_order_id: lsxId,
      vt_key: input.khoa,
      kind: input.loai,
      body: input.noiDung,
      material_name: input.tenVt,
      created_by: user.id,
    })
    if (kq.trung)
      throw Conflict(
        'Vật tư này đã được đánh dấu không phải đặt — tải lại trang để thấy.',
        'DA_DANH_DAU',
      )
    return { id: kq.id }
  },

  async xoa(user: User, lsxId: string, id: string): Promise<{ ok: true }> {
    await gacGhi(user, lsxId)
    const g = await vatTuLenhGhiRepo.theoId(id)
    if (!g || g.production_order_id !== lsxId) throw NotFound(DA_XOA)
    // Cùng luật với nút Xoá trên màn (`duocXoaGhiLenh`); quyền ghi đã gác ở `gacGhi`.
    const toi = { id: user.id, admin: user.role === 'admin' }
    if (!duocXoaGhiLenh({ loai: g.kind, aiId: g.created_by }, toi, true))
      throw Forbidden('Chỉ người ghi mới xoá được ghi chú này')
    if ((await vatTuLenhGhiRepo.xoa(id)) === 0) throw NotFound(DA_XOA)
    if (g.kind === 'skip') {
      // Vết của lượt bỏ dấu. Ghi sau khi đã xoá và nuốt lỗi: việc người dùng bấm đã thành.
      try {
        const ten = g.created_by
          ? (await bangKeMuaRepo.tenNguoi([g.created_by])).get(g.created_by)
          : null
        const body =
          `Bỏ dấu “không phải đặt” (${ten || 'không rõ ai'} đánh dấu ${gioGonVn(g.created_at)}, lý do: ${g.body})`.slice(
            0,
            1000,
          )
        await vatTuLenhGhiRepo.them({
          production_order_id: lsxId,
          vt_key: g.vt_key,
          kind: 'note',
          body,
          material_name: g.material_name,
          created_by: user.id,
        })
      } catch (e) {
        console.error('[vat-tu-lenh] không ghi được vết bỏ dấu không phải đặt:', e)
      }
    }
    return { ok: true }
  },
}

/** Dùng cho route: id phải là uuid — sai thì 400, không để Postgres ném lỗi. */
export function laUuidGhi(s: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s))
    throw BadRequest('Mã không hợp lệ')
  return s
}
