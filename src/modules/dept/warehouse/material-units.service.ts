import { type z } from 'zod'
import { type User } from '@/modules/core/users/users.repo'
import { assertAction } from '@/modules/core/rbac/rbac.service'
import { BadRequest, NotFound } from '@/server/http'
import {
  cauDonVi,
  giaiDong,
  giongNhau,
  goiYCungUng,
  type DonViKhac,
  type DongDonVi,
} from '@/lib/don-vi-khac'
import { emit } from '@/events/bus'
import '@/events/register'
import { materialsRepo } from './warehouse.repo'
import { materialUnitsRepo } from './material-units.repo'
import { type materialUnitsSchema } from './material-units.schema'

const cau = (ds: DonViKhac[], dvt: string) =>
  ds.length ? ds.map((d) => cauDonVi(d, dvt)).join(' · ') : null

/** Đơn vị khác của vật tư (0314). Đọc: ai xem được kho. Ghi: Kho (`warehouse.material.update`). */
export const materialUnitsService = {
  async list(user: User, materialId: string): Promise<DonViKhac[]> {
    void user // cùng mức xem với bản ghi vật tư (canViewWarehouse = mọi người đăng nhập)
    return materialUnitsRepo.list(materialId)
  },

  /**
   * Hệ số Cung ứng đã ghi cho mã ("1 Cây ≈ 6,5 Kg" — đơn vị tính giá + `unit2_factor`)
   * để form khai của Kho điền sẵn: một mã một nguồn hệ số (luật 3, 09/12/2026).
   */
  async goiY(user: User, materialId: string): Promise<DongDonVi | null> {
    void user
    const m = await materialsRepo.findById(materialId)
    if (!m) throw NotFound('Vật tư không tồn tại')
    return goiYCungUng(m, m.unit)
  },

  async replace(
    user: User,
    materialId: string,
    input: z.infer<typeof materialUnitsSchema>,
  ): Promise<DonViKhac[]> {
    await assertAction(user, 'warehouse.material.update')
    const m = await materialsRepo.findById(materialId)
    if (!m) throw NotFound('Vật tư không tồn tại')
    const { ds, loi } = giaiDong(input.dong, m.unit)
    const dau = Object.entries(loi)[0]
    if (dau) throw BadRequest(`Đơn vị khác dòng ${Number(dau[0]) + 1}: ${dau[1]}`)
    const before = await materialUnitsRepo.list(materialId)
    if (giongNhau(before, ds)) return before
    await materialUnitsRepo.replace(materialId, ds, user.id)
    // Vết (0177) đi chung sổ với các ô khác của mã — tab Lịch sử của hộp Sửa mã.
    await emit({
      name: 'material.changed',
      material_id: materialId,
      material_code: m.code,
      actor_id: user.id,
      source: 'manual',
      source_ref: null,
      changes: [
        { field: 'don_vi_khac', before: cau(before, m.unit), after: cau(ds, m.unit) },
      ],
    })
    return materialUnitsRepo.list(materialId)
  },
}
