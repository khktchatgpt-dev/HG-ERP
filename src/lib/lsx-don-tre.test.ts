import { describe, expect, it } from 'vitest'
import { donSeTre, soNgayTreMoc } from './lsx-don-tre'

const don = (o: Partial<Parameters<typeof donSeTre>[0]> = {}) => ({
  status: 'ordered',
  expected_at: '2026-12-14',
  late: false,
  ...o,
})

describe('donSeTre', () => {
  it('hẹn về sau mốc vật tư thì sẽ trễ', () => {
    expect(donSeTre(don(), '2026-12-12')).toBe(true)
  })
  it('hẹn về đúng mốc hoặc trước mốc thì chưa trễ', () => {
    expect(donSeTre(don({ expected_at: '2026-12-12' }), '2026-12-12')).toBe(false)
    expect(donSeTre(don({ expected_at: '2026-12-10' }), '2026-12-12')).toBe(false)
  })
  it('đơn đã quá hẹn thuộc cột Quá hẹn, không đếm lại ở đây', () => {
    expect(donSeTre(don({ late: true }), '2026-12-12')).toBe(false)
  })
  it('đơn nháp, chờ duyệt, đã về đủ, đã huỷ không tính', () => {
    for (const status of ['draft', 'pending_approval', 'received', 'cancelled']) {
      expect(donSeTre(don({ status }), '2026-12-12')).toBe(false)
    }
  })
  it('thiếu mốc hoặc thiếu ngày hẹn thì không có gì để so', () => {
    expect(donSeTre(don(), null)).toBe(false)
    expect(donSeTre(don({ expected_at: null }), '2026-12-12')).toBe(false)
  })
  it('bỏ qua phần giờ của ngày', () => {
    expect(donSeTre(don({ expected_at: '2026-12-12T23:00:00Z' }), '2026-12-12')).toBe(
      false,
    )
  })
})

describe('soNgayTreMoc', () => {
  it('đếm số ngày hẹn về chậm hơn mốc', () => {
    expect(soNgayTreMoc('2026-12-14', '2026-12-12')).toBe(2)
    expect(soNgayTreMoc('2026-12-10', '2026-12-12')).toBe(-2)
  })
  it('thiếu một trong hai ngày thì null', () => {
    expect(soNgayTreMoc(null, '2026-12-12')).toBeNull()
    expect(soNgayTreMoc('2026-12-12', null)).toBeNull()
  })
})
