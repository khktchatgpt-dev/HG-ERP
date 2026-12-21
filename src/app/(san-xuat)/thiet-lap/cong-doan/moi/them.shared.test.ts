import { describe, expect, it } from 'vitest'
import { defaultStageMeta, type CountLevel } from '@/lib/stage-config'
import type { MucThuTu } from '@/lib/thu-tu-cong-doan'
import {
  goiYDungSau,
  lyDoChuaThem,
  lyDoMa,
  lyDoThuTuThem,
  maTrongDai,
  metaThem,
  oMacDinh,
  sauKhiThem,
  type BanThem,
} from './them.shared'

/**
 * TRANG THÊM CÔNG ĐOẠN — B3 (Q6) bản vẽ dựng lại 21/12/2026. Danh mục như DB 12/2026:
 * Phôi đếm chi tiết, Hàn là công đoạn ghép, chặng thành phẩm từ Lắp ráp; Đan ngừng
 * dùng để thử công đoạn ngừng dùng nằm giữa.
 */
const muc = (
  code: string,
  label: string,
  lv: CountLevel,
  is_active = true,
): MucThuTu => ({
  code,
  label,
  is_active,
  meta: { ...defaultStageMeta(code), count_level: lv },
})
const DS: MucThuTu[] = [
  muc('phoi', 'Phôi', 'part'),
  muc('han', 'Hàn', 'cluster'),
  muc('nguoi', 'Nguội', 'cluster'),
  muc('son', 'Sơn', 'cluster'),
  muc('dan', 'Đan', 'cluster', false),
  muc('may', 'May', 'part'),
  muc('lap_rap', 'Lắp ráp', 'unit'),
  muc('dong_goi', 'Đóng gói', 'unit'),
]
const danGiay = (p: Partial<BanThem> = {}): BanThem => ({
  label: 'Dán giấy',
  code: 'dan_giay',
  count_level: 'cluster',
  after: 'son',
  ap_cho: null,
  ...p,
})

describe('sauKhiThem — dải "Sau khi thêm" = thứ tự cột mới', () => {
  it('Dán giấy đứng sau Sơn: chen giữa Sơn và May, công đoạn ngừng dùng giữ chỗ', () => {
    const xs = sauKhiThem(DS, danGiay())
    expect(xs.map((s) => s.code)).toEqual([
      'phoi',
      'han',
      'nguoi',
      'son',
      'dan_giay',
      'dan',
      'may',
      'lap_rap',
      'dong_goi',
    ])
    expect(xs.find((s) => s.code === 'dan_giay')!.meta.count_level).toBe('cluster')
  })
  it('chưa gõ gì: công đoạn mới vẫn có chỗ trên dải (mã tạm), tên "Công đoạn mới"', () => {
    const t = danGiay({ label: '', code: '' })
    const moi = sauKhiThem(DS, t).find((s) => s.code === maTrongDai(DS, t))!
    expect(moi.label).toBe('Công đoạn mới')
  })
  it('gõ mã trùng (son): dải vẫn mỗi mã một ô, Sơn thật giữ nguyên chỗ và đếm bằng', () => {
    const t = danGiay({ code: 'son', count_level: 'part' })
    const codes = sauKhiThem(DS, t).map((s) => s.code)
    expect(new Set(codes).size).toBe(codes.length)
    expect(maTrongDai(DS, t)).not.toBe('son')
    expect(sauKhiThem(DS, t).find((s) => s.code === 'son')!.meta.count_level).toBe(
      'cluster',
    )
  })
})

describe('lyDoThuTuThem — câu đỏ dưới ô, cùng luật máy chủ', () => {
  it('Dán giấy đếm cụm sau Sơn: được', () => {
    expect(lyDoThuTuThem(DS, danGiay())).toBeNull()
  })
  it('đếm cụm mà đứng sau Lắp ráp: chặn — chặng thành phẩm luôn ở cuối', () => {
    expect(lyDoThuTuThem(DS, danGiay({ after: 'lap_rap' }))).toMatch(
      /Dán giấy đếm theo cụm không đứng sau Lắp ráp/,
    )
  })
  it('đếm cụm mà đứng ngay sau Phôi: thành công đoạn ghép thay Hàn — chặn', () => {
    expect(lyDoThuTuThem(DS, danGiay({ after: 'phoi' }))).toMatch(
      /Dán giấy sẽ thành công đoạn ghép thay Hàn/,
    )
  })
  it('đếm chi tiết sau Phôi: được (không đổi công đoạn ghép)', () => {
    expect(lyDoThuTuThem(DS, danGiay({ after: 'phoi', count_level: 'part' }))).toBeNull()
  })
})

describe('goiYDungSau — nút "Đặt Đứng sau = …"', () => {
  it('đếm cụm sau Lắp ráp → lùi về chỗ gần nhất còn được (May)', () => {
    expect(goiYDungSau(DS, danGiay({ after: 'lap_rap' }))).toBe('may')
  })
  it('đếm cụm sau Phôi → tiến lên Hàn', () => {
    expect(goiYDungSau(DS, danGiay({ after: 'phoi' }))).toBe('han')
  })
  it('đếm bộ sau Sơn → tiến tới sau May (đứng sau mọi công đoạn chi tiết, cụm)', () => {
    expect(goiYDungSau(DS, danGiay({ count_level: 'unit' }))).toBe('may')
  })
  it('gợi ý luôn là chỗ được, và bỏ qua công đoạn ngừng dùng', () => {
    for (const after of ['phoi', 'lap_rap', 'dong_goi']) {
      for (const count_level of ['part', 'cluster', 'unit'] as const) {
        const t = danGiay({ after, count_level })
        if (!lyDoThuTuThem(DS, t)) continue
        const g = goiYDungSau(DS, t)
        expect(g).not.toBe('dan')
        expect(g && lyDoThuTuThem(DS, { ...t, after: g })).toBeNull()
      }
    }
  })
})

describe('lyDoChuaThem / lyDoMa — tên và mã', () => {
  it('thiếu tên, mã sai dạng, mã trùng (nói trùng với công đoạn nào), mã "moi"', () => {
    expect(lyDoChuaThem(DS, danGiay({ label: ' ' }))).toBe('Nhập tên công đoạn')
    expect(lyDoMa(DS, '')).toMatch(/Mã trống/)
    expect(lyDoMa(DS, 'Dan giay')).toMatch(/chữ thường không dấu/)
    expect(lyDoMa(DS, 'son')).toBe('Mã "son" đã là mã của Sơn — đổi mã khác')
    expect(lyDoMa(DS, 'moi')).toMatch(/trùng đường dẫn trang Thêm/)
    expect(lyDoChuaThem(DS, danGiay())).toBeNull()
  })
})

describe('metaThem / oMacDinh — thứ gửi lên và thứ bày ở phần làm sau', () => {
  it('áp cho chỉ đi kèm công đoạn đếm chi tiết', () => {
    expect(metaThem(danGiay({ count_level: 'part', ap_cho: ['WOOD'] })).ap_cho).toEqual([
      'WOOD',
    ])
    expect(metaThem(danGiay({ ap_cho: ['WOOD'] })).ap_cho).toBeNull()
  })
  it('ô mặc định đọc từ cấu hình mặc định, luôn có Đạt', () => {
    expect(oMacDinh('dan_giay')).toMatch(/^Đạt, /)
  })
})
