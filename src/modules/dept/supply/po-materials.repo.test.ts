import { beforeEach, describe, expect, it, vi } from 'vitest'
import { boBotTu, poMaterialsRepo } from './po-materials.repo'
import type { PoMaterial } from '@/lib/po-material.types'

const vt = (code: string, name: string, spec: string | null = null) => ({ id: code, code, name, spec, unit: 'Cái' }) as PoMaterial // prettier-ignore
const khop = async (
  spec: string | null,
  ds: PoMaterial[],
  name = 'Thanh V Bàn Tròn 70',
  { dungCo = [], unit }: { dungCo?: PoMaterial[]; unit?: string } = {},
) => {
  // prettier-ignore
  vi.spyOn(poMaterialsRepo, 'search').mockResolvedValue(ds)
  vi.spyOn(poMaterialsRepo, 'timTheoCo').mockResolvedValue(dungCo)
  const [r] = await poMaterialsRepo.matchMany([{ name, spec, unit }])
  return [r.match?.code ?? null, r.confidence]
}
beforeEach(() => void vi.restoreAllMocks())

describe('khớp mã theo tên + quy cách', () => {
  const hai = [vt('A', 'Thanh V - Bàn Tròn 70', '50x50x300'), vt('B', 'Thanh V - Bàn Tròn 70', '50x50x95')] // prettier-ignore
  it('cùng tên khác cỡ → chọn đúng cỡ trên tờ, bỏ qua khoảng trắng và đuôi mm', async () => {
    expect(await khop('50 x 50 x 95 mm', hai)).toEqual(['B', 'sure'])
  })
  it('không cỡ nào trùng → chỉ đề cử; mã chưa khai quy cách cũng chỉ đề cử', async () => {
    expect(await khop('50x50x120', hai)).toEqual(['A', 'fuzzy'])
    expect(await khop('50x50x120', [...hai, vt('C', 'Thanh V - Bàn Tròn 70')])).toEqual(['C', 'fuzzy']) // prettier-ignore
  })
  it('tờ không ghi quy cách → như cũ', async () => {
    expect(await khop(null, hai)).toEqual(['A', 'sure'])
  })
  it('mã chung chưa ghi cỡ nhường mã đúng cỡ; nhiều mã đúng cỡ thì không chọn', async () => {
    const chung = vt('SAT', 'Thép tấm')
    const dung = vt('ST', 'Thép tấm 1500x3000x3mm')
    const o = { dungCo: [dung] }
    expect(await khop('1500x3000x3', [chung], 'Thép tấm', o)).toEqual(['ST', 'fuzzy'])
    const nhieu = { dungCo: [vt('X', 'Thép tấm 10x20 đen'), vt('Y', 'Thép tấm 10x20 trắng')] } // prettier-ignore
    expect(await khop('10x20', [chung], 'Thép tấm', nhieu)).toEqual([null, null])
  })
  it('trùng tên mà khác đơn vị → không ghi chắc', async () => {
    const m = [vt('A', 'Thanh V Bàn Tròn 70')]
    expect(await khop(null, m, undefined, { unit: 'Kg' })).toEqual(['A', 'fuzzy'])
    expect(await khop(null, m, undefined, { unit: 'con' })).toEqual(['A', 'sure'])
  })
  it('tìm không ra → trả mã gần giống làm gợi ý, KHÔNG tự nhận là khớp', async () => {
    vi.spyOn(poMaterialsRepo, 'gan').mockResolvedValue([vt('D', 'Nệm ghế Halli màu đen')])
    vi.spyOn(poMaterialsRepo, 'search').mockResolvedValue([])
    vi.spyOn(poMaterialsRepo, 'timTheoCo').mockResolvedValue([])
    const [r] = await poMaterialsRepo.matchMany([{ name: 'Nệm ghế Halli màu tím' }])
    expect([r.match, r.confidence, r.candidates[0].code]).toEqual([null, null, 'D'])
  })
})

it('boBotTu: bỏ một rồi hai từ, tên hai từ thì thôi', () => {
  expect(boBotTu(['a', 'b'])).toEqual([])
  expect(boBotTu(['a', 'b', 'c'])).toEqual([[['b', 'c'], ['a', 'c'], ['a', 'b']]]) // prettier-ignore
  expect(boBotTu(['a', 'b', 'c', 'd', 'e']).map((x) => x.length)).toEqual([5, 10])
})
