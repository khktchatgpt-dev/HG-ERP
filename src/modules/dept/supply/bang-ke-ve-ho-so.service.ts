import { BadRequest, Conflict, NotFound } from '@/server/http'
import type { User } from '@/modules/core/users/users.repo'
import { assertAction, canAction } from '@/modules/core/rbac/rbac.service'
import {
  partGroupsRepo,
  productProfileRepo,
  productsRepo,
} from '@/modules/dept/technical/technical.repo'
import { productsService } from '@/modules/dept/technical/technical.service'
import { xemVeHoSo, type XemVeHoSoKq } from '@/lib/bang-ke-ve-ho-so'
import { bangKeMuaRepo } from './bang-ke-mua.repo'
import { QUYEN_SUA_BANG_KE } from './bang-ke-mua.service'
import type { VeHoSoInput, XemVeHoSoInput } from './bang-ke-mua.schema'
import { vatTuLenhRepo } from './vat-tu-lenh.repo'

/**
 * CẬP NHẬT MỘT LOẠI CỦA BẢNG KÊ MUA VÀO ĐỊNH MỨC HỒ SƠ SẢN PHẨM (Phần 2, 24/12/2026).
 * Luật ở `lib/bang-ke-ve-ho-so` (thuần, có test) — đây chỉ nạp dữ liệu, gác quyền, gọi
 * luật và ghi qua `productsService.capNhatDinhMucMua` (không mở đường ghi riêng vào bảng
 * định mức).
 *
 * Quyền: XEM TRƯỚC = người sửa được bảng kê mua (`supply.po.manage`); GHI = thêm
 * `technical.bom.save_mua` (0331: Cung ứng; ai sửa được BOM thì sẵn có).
 *
 * Bảng kê KHÔNG bị xoá hay sửa: nó vẫn là nguồn số cần của loại đó trên trang Theo dõi
 * (lý do ở đầu file lib). Hồ sơ không mất dòng nào: chỉ thêm dòng thiếu và sửa vài ô.
 */

/** Thao tác gác việc ghi định mức vật tư mua vào hồ sơ. */
export const QUYEN_VE_HO_SO = 'technical.bom.save_mua'

export const duocVeHoSo = (user: User): Promise<boolean> =>
  canAction(user, QUYEN_VE_HO_SO)

/** Đọc hai phía của một sản phẩm rồi dựng bản xem trước cho một loại. */
async function nap(input: XemVeHoSoInput) {
  const [sp, dong, hs, nhom] = await Promise.all([
    productsRepo.findById(input.product_id),
    vatTuLenhRepo.needs([input.product_id]),
    productProfileRepo.parts(input.product_id),
    partGroupsRepo.list(false),
  ])
  if (!sp) throw NotFound('Sản phẩm này không còn trong thư viện — tải lại trang.')
  const { links, mats } = await vatTuLenhRepo.links(dong.map((d) => d.id))
  const matCua = new Map(mats.map((m) => [m.id, m]))
  const xem = xemVeHoSo({
    loai: input.loai,
    dong,
    ma: links
      .filter((l) => !l.is_suggestion)
      .map((l) => {
        const m = matCua.get(l.material_id)
        return { need_id: l.need_id, code: m?.code ?? '?', unit: m?.unit ?? null }
      }),
    hs,
    khoa: !!sp.locked_at,
    maHopLe: nhom.map((g) => g.code),
  })
  return { sp, xem }
}

export const bangKeVeHoSoService = {
  /** Bản xem trước: hồ sơ sẽ thêm dòng nào, sửa ô nào, vướng gì. */
  async xemTruoc(user: User, input: XemVeHoSoInput): Promise<XemVeHoSoKq> {
    await assertAction(user, QUYEN_SUA_BANG_KE)
    const [{ sp, xem }, duocGhi] = await Promise.all([nap(input), duocVeHoSo(user)])
    const { ghi: _ghi, ...kq } = xem
    return { ...kq, sp: { code: sp.code, name: sp.name }, duocGhi }
  },

  /**
   * Ghi bản xem trước vào định mức hồ sơ. Từ chối khi còn vướng, khi hai phía đã đổi từ
   * lúc xem (`phien`), hoặc khi hồ sơ đã khớp sẵn.
   */
  async capNhat(
    user: User,
    input: VeHoSoInput,
  ): Promise<{ added: number; updated: number }> {
    await assertAction(user, QUYEN_SUA_BANG_KE)
    await assertAction(user, QUYEN_VE_HO_SO)
    const { sp, xem } = await nap(input)
    if (xem.chan) throw BadRequest(xem.chan, 'VE_HO_SO_VUONG')
    if (xem.phien !== input.phien)
      throw Conflict(
        'Bảng kê mua hoặc định mức hồ sơ vừa có người sửa — xem lại rồi cập nhật.',
        'DA_DOI',
      )
    const { moi, doi, dien } = xem.dem
    if (moi + doi + dien === 0)
      throw BadRequest(`Định mức ${xem.nhan} ở hồ sơ đã khớp bảng kê mua.`, 'DA_KHOP')

    const kq = await productsService.capNhatDinhMucMua(user.id, sp.id, xem.ghi)
    await bangKeMuaRepo.ghiNhatKy([
      {
        need_id: null,
        product_id: sp.id,
        need_name: `Loại ${xem.nhan}`,
        changes: [
          `Cập nhật ${xem.nhan} vào định mức hồ sơ: thêm ${moi} dòng, đổi định mức / đơn vị / mã ${doi} dòng, điền thêm quy cách / ghi chú ${dien} dòng`,
        ],
        actor_id: user.id,
      },
    ])
    return kq
  },
}
