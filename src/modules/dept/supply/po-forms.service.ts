import { gonBoCot, laCotGoc, loiBoCot, type FormCol } from '@/lib/po-form'
import { isPoTemplate, poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { BadRequest, Conflict, NotFound } from '@/server/http'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import type { User } from '@/modules/core/users/users.repo'
import { poFormsRepo, type PoFormRow, type PoFormSnapshot } from './po-forms.repo'
import type { PoFormCreate, PoFormUpdate } from './po-forms.schema'

/**
 * MẪU ĐƠN MUA TỰ SỬA (0333). Người lập đơn mua (`supply.po.manage`) sửa được bộ cột;
 * cách tính tiền theo `base_template` thì không. Mỗi mẫu ghi người sửa gần nhất.
 */
function kiem(t: PoTemplate, cols: FormCol[]): FormCol[] {
  const loi = loiBoCot(t, cols)
  if (loi) throw BadRequest(loi)
  return gonBoCot(t, cols)
}
const trungTen = () => Conflict('Đã có mẫu trùng tên — đặt tên khác')

async function mauTuDat(id: string): Promise<PoFormRow> {
  const f = (await poFormsRepo.list()).find((x) => x.id === id && !x.is_base)
  if (!f) throw NotFound('Mẫu đơn không còn — có thể đã bị bỏ')
  return f
}

export const poFormsService = {
  list: () => poFormsRepo.list(),

  async create(user: User, input: PoFormCreate): Promise<{ id: string }> {
    await assertAction(user, 'supply.po.manage')
    const r = await poFormsRepo.insert({
      ...input,
      columns: kiem(input.base_template, input.columns),
      is_base: false,
      user_id: user.id,
    })
    if (r === 'trung') throw trungTen()
    return r
  },

  /** `ma` = khoá mẫu có sẵn ('outsourcing') hoặc id mẫu tự đặt. */
  async update(user: User, ma: string, input: PoFormUpdate): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    if (!isPoTemplate(ma)) {
      const f = await mauTuDat(ma)
      const columns = kiem(f.base_template, input.columns)
      if ((await poFormsRepo.patch(ma, { name: input.name, columns }, user.id)) === 'trung') throw trungTen() // prettier-ignore
      return
    }
    const columns = kiem(ma, input.columns)
    // Sửa về đúng bộ cột gốc = không cần giữ bản sửa.
    if (laCotGoc(ma, columns)) return poFormsRepo.removeBase(ma)
    const co = (await poFormsRepo.list()).find((x) => x.is_base && x.base_template === ma)
    if (co) await poFormsRepo.patch(co.id, { columns }, user.id)
    else {
      const r = await poFormsRepo.insert({ base_template: ma, name: poTemplateMeta(ma).label, is_base: true, columns, user_id: user.id }) // prettier-ignore
      if (r === 'trung') throw Conflict('Người khác vừa sửa mẫu này — tải lại trang')
    }
  },

  /** Mẫu có sẵn → về bộ cột gốc. Mẫu tự đặt → bỏ khỏi danh sách (đơn cũ giữ tờ của nó). */
  async remove(user: User, ma: string): Promise<void> {
    await assertAction(user, 'supply.po.manage')
    if (isPoTemplate(ma)) return poFormsRepo.removeBase(ma)
    await mauTuDat(ma)
    await poFormsRepo.patch(ma, { is_active: false }, user.id)
  },

  /**
   * Bộ cột sẽ CHỤP vào đơn. `formId` rỗng = mẫu có sẵn: đã sửa thì chụp bản sửa, chưa
   * sửa thì null (in theo bộ cột gốc trong code). Gọi TRƯỚC khi ghi đơn để mẫu sai là
   * báo lỗi ngay, không để lại đơn dở.
   */
  async chup(
    t: PoTemplate,
    formId: string | null | undefined,
  ): Promise<PoFormSnapshot | null> {
    // prettier-ignore
    const f = formId
      ? await mauTuDat(formId)
      : (await poFormsRepo.list()).find((x) => x.is_base && x.base_template === t)
    if (!f) return null
    if (f.base_template !== t) throw BadRequest('Mẫu đơn không khớp cách tính tiền — chọn lại mẫu') // prettier-ignore
    return { form_id: f.is_base ? null : f.id, form_name: f.name, columns: f.columns }
  },

  luuChup: (poId: string, s: PoFormSnapshot | null) => poFormsRepo.saveSnapshot(poId, s),
  cuaDon: (poId: string) => poFormsRepo.snapshot(poId),
}
