import { describe, expect, it } from 'vitest'
import { chanNgungDung, lyDoNgungLoi } from './ngung-dung-ma'

describe('lyDoNgungLoi — lý do phải nói được điều gì', () => {
  it('chặn lý do một chữ (12/20 lý do đo 18/12 là "không")', () => {
    for (const r of ['không', 'không có', 'ko', '   ', undefined, null, 'x  y  z'])
      expect(lyDoNgungLoi(r)).not.toBeNull()
  })
  it('nhận lý do có nội dung', () => {
    expect(lyDoNgungLoi('trùng VIT0019, gộp về mã đó')).toBeNull()
    expect(lyDoNgungLoi('NCC ngừng sản xuất')).toBeNull()
  })
})

describe('chanNgungDung — còn đơn chạy hoặc còn tồn thì chặn', () => {
  it('không vướng gì thì rỗng', () => {
    expect(chanNgungDung({ don: [], ton: 0 })).toEqual([])
    expect(chanNgungDung({ don: [], ton: -2 })).toEqual([])
  })
  it('còn đơn chạy: nói mã đơn và cách gỡ', () => {
    const [c] = chanNgungDung({ don: ['PO-2026-0279'], ton: 0 })
    expect(c).toContain('PO-2026-0279')
    expect(c).toContain('đổi dòng đó sang mã giữ lại')
  })
  it('nhiều đơn thì cắt sau 4 mã', () => {
    const [c] = chanNgungDung({ don: ['A', 'B', 'C', 'D', 'E', 'F'], ton: 0 })
    expect(c).toContain('A, B, C, D và 2 đơn khác')
  })
  it('còn tồn: số theo luật VN kèm đơn vị', () => {
    const r = chanNgungDung({ don: ['PO-1'], ton: 1390.5 }, 'cái')
    expect(r).toHaveLength(2)
    expect(r[1]).toContain('1.390,5 cái')
  })
})
