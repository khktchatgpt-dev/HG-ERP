import { componentsRepo, type ComponentRow } from './components.repo'
import { FINISH_ROW_NAME, isFinishRow, lineUnit } from '@/lib/finish-stages'
import type { Counting } from '@/lib/stage-config'

/**
 * VẬT CHẤT HOÁ dòng THÀNH PHẨM (chặng sau sơn, lib/finish-stages) — một hàm
 * cho MỌI đường ghi vào nó, như `materializeDefaultAssembly` làm cho cụm mặc
 * nhiên. Trước 03/12/2026 khối này nằm trong `entriesService.record`, nên
 * phiếu giao tổ không trỏ được vào bộ thành phẩm chưa ghi sổ: từ Lắp ráp trở
 * đi lập phiếu ra 0 dòng (đo trên 02/26-27 ROSCO). Xưởng là hàng đi trước sổ.
 *
 * Khác cụm mặc nhiên: KHÔNG gộp chi tiết nào và không chốt final_stage cho ai
 * — bốn bước này không ăn vào chi tiết, chúng đếm cả bộ; dòng sinh ra cũng
 * không mang group_code.
 */
export async function materializeFinishRow(args: {
  lsxId: string
  line: { id: string; unit: string | null | undefined }
  lineComps: ComponentRow[]
  counting: Counting
}): Promise<{ real: ComponentRow; created: boolean }> {
  const { lsxId, line, lineComps, counting } = args
  const existing = lineComps.find((c) => isFinishRow(c, counting.finish))
  if (existing) return { real: existing, created: false }
  const fields = {
    production_order_id: lsxId,
    production_order_line_id: line.id,
    kind: 'assembly' as const,
    cluster: null,
    name: FINISH_ROW_NAME,
    group_code: null,
    unit: lineUnit(line.unit),
    qty_per_unit: 1,
    first_stage: counting.finish[0],
    final_stage: counting.finish[counting.finish.length - 1],
    note: null,
  }
  const newId = await componentsRepo.insertOne(fields)
  const real: ComponentRow = {
    ...fields,
    id: newId,
    stages: null,
    material_id: null,
    material_type: null,
    spec_thickness_mm: null,
    spec_width_mm: null,
    spec_length_mm: null,
    wall_thickness_mm: null,
    dm_kg: null,
    pcs_per_bar: null,
    qty_per_assembly: null,
    sort_order: 9999,
    material_code: null,
    material_name: null,
    material_unit: null,
  }
  return { real, created: true }
}
