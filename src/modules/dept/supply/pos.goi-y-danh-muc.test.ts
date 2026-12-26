import { expect, it, vi } from 'vitest'
import { materialsRepo } from '@/modules/dept/warehouse/warehouse.repo'
import { posService } from './pos.service'

it('gợi ý cập nhật danh mục hỏi MỘT lượt cho cả đơn, không hỏi từng vật tư', async () => {
  const nhieu = vi.spyOn(materialsRepo, 'findByIds').mockResolvedValue([])
  const tung = vi.spyOn(materialsRepo, 'findById').mockResolvedValue(null)
  const dong = (id: string) => ({ material_id: id, qty_ordered: 1, unit_price: 100 })
  await posService.catalogSuggestions(['a', 'b', 'c', 'a'].map(dong) as never, 'VND')
  expect(nhieu.mock.calls).toEqual([[['a', 'b', 'c']]])
  expect(tung).not.toHaveBeenCalled()
})
