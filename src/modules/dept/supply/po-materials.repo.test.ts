import { beforeEach, describe, expect, it, vi } from 'vitest'
import { boBotTu, poMaterialsRepo } from './po-materials.repo'
import type { PoMaterial } from '@/lib/po-material.types'

const vt = (code: string, name: string, spec: string | null = null) => ({ id: code, code, name, spec, unit: 'Cái' }) as PoMaterial // prettier-ignore
const khop = async (
  spec: string | null,
  ds: PoMaterial[],
  name = 'Thanh V Bàn Tròn 70',
) => {
  // prettier-ignore
  vi.spyOn(poMaterialsRepo, 'search').mockResolvedValue(ds)
  const [r] = await poMaterialsRepo.matchMany([{ name, spec }])
  return [r.match?.code ?? null, r.confidence]
}
beforeEach(() => void vi.restoreAllMocks())

describe('khớp mã theo tên + quy cách', () => {
  const hai = [vt('A', 'Thanh V - Bàn Tròn 70', '50x50x300'), vt('B', 'Thanh V - Bàn Tròn 70', '50x50x95')] // prettier-ignore
  it('cùng tên khác cỡ → chọn đúng cỡ trên tờ, bỏ qua khoảng trắng và đuôi mm', async () => {
    expect(await khop('50 x 50 x 95 mm', hai)).toEqual(['B', 'sure'])
  })
  it('không cỡ nào trùng → chỉ đề cử; mã chưa khai quy cách thì nhận', async () => {
    expect(await khop('50x50x120', hai)).toEqual(['A', 'fuzzy'])
    expect(await khop('50x50x120', [...hai, vt('C', 'Thanh V - Bàn Tròn 70')])).toEqual(['C', 'sure']) // prettier-ignore
  })
  it('tờ không ghi quy cách → như cũ', async () => {
    expect(await khop(null, hai)).toEqual(['A', 'sure'])
  })
  it('tìm không ra → trả mã gần giống làm gợi ý, KHÔNG tự nhận là khớp', async () => {
    vi.spyOn(poMaterialsRepo, 'gan').mockResolvedValue([vt('D', 'Nệm ghế Halli màu đen')])
    vi.spyOn(poMaterialsRepo, 'search').mockResolvedValue([])
    const [r] = await poMaterialsRepo.matchMany([{ name: 'Nệm ghế Halli màu tím' }])
    expect([r.match, r.confidence, r.candidates[0].code]).toEqual([null, null, 'D'])
  })
})

it('boBotTu: bỏ một rồi hai từ, tên hai từ thì thôi', () => {
  expect(boBotTu(['a', 'b'])).toEqual([])
  expect(boBotTu(['a', 'b', 'c'])).toEqual([[['b', 'c'], ['a', 'c'], ['a', 'b']]]) // prettier-ignore
  expect(boBotTu(['a', 'b', 'c', 'd', 'e']).map((x) => x.length)).toEqual([5, 10])
})
