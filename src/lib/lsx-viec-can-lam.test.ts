import { describe, expect, it } from 'vitest'
import { demViec, viecCuaDon, type DonViec } from './lsx-viec-can-lam'

const don = (o: Partial<DonViec> = {}): DonViec => ({
  id: 'a',
  status: 'confirmed',
  expected_at: '2026-12-10',
  late: false,
  assignee_name: 'Nga',
  ...o,
})

describe('viecCuaDon', () => {
  it('đơn ổn không dính việc nào', () => {
    expect(viecCuaDon(don(), '2026-12-20')).toEqual([])
  })
  it('quá hẹn chỉ khi chưa về đủ / chưa huỷ', () => {
    expect(viecCuaDon(don({ late: true }), null)).toContain('qua_hen')
    expect(viecCuaDon(don({ late: true, status: 'received' }), null)).not.toContain(
      'qua_hen',
    )
    expect(viecCuaDon(don({ late: true, status: 'cancelled' }), null)).toEqual([])
  })
  it('sẽ trễ khi hẹn sau mốc vật tư', () => {
    expect(viecCuaDon(don({ expected_at: '2026-12-25' }), '2026-12-20')).toEqual([
      'se_tre',
    ])
  })
  it('đã chốt mà chưa hẹn', () => {
    expect(viecCuaDon(don({ expected_at: null }), null)).toEqual(['chua_hen'])
    expect(viecCuaDon(don({ expected_at: null, status: 'draft' }), null)).not.toContain(
      'chua_hen',
    )
  })
  it('nháp và chờ duyệt là chưa gửi', () => {
    expect(viecCuaDon(don({ status: 'draft' }), null)).toEqual(['chua_gui'])
    expect(viecCuaDon(don({ status: 'pending_approval' }), null)).toEqual(['chua_gui'])
  })
  it('chưa giao ai chỉ tính đơn còn sống', () => {
    expect(viecCuaDon(don({ assignee_name: null }), null)).toEqual(['chua_giao'])
    expect(viecCuaDon(don({ assignee_name: null, status: 'received' }), null)).toEqual(
      [],
    )
    expect(viecCuaDon(don({ assignee_name: null, status: 'cancelled' }), null)).toEqual(
      [],
    )
  })
})

describe('demViec', () => {
  it('đếm và gom id từng việc', () => {
    const r = demViec(
      [
        don({ id: '1', late: true, assignee_name: null }),
        don({ id: '2', status: 'draft' }),
        don({ id: '3' }),
      ],
      null,
    )
    expect(r.qua_hen.n).toBe(1)
    expect(r.chua_giao.ids.has('1')).toBe(true)
    expect(r.chua_gui.ids.has('2')).toBe(true)
    expect(r.se_tre.n).toBe(0)
  })
})
