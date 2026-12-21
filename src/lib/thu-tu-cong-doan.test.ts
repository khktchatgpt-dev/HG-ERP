import { describe, expect, it } from 'vitest'
import { defaultStageMeta, type CountLevel } from './stage-config'
import { chenSau, doiCho, lyDoThuTu, theoThuTu, type MucThuTu } from './thu-tu-cong-doan'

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

// Danh mục thật (đo DB 21/12/2026).
const DM: MucThuTu[] = [
  muc('phoi', 'Phôi', 'part'),
  muc('han', 'Hàn', 'cluster'),
  muc('nguoi', 'Nguội', 'cluster'),
  muc('mai', 'Mài', 'cluster'),
  muc('son', 'Sơn', 'cluster'),
  muc('moc', 'Gỗ', 'part'),
  muc('dan', 'Đan (mây/nhựa)', 'cluster'),
  muc('may', 'May (nệm/bọc)', 'part'),
  muc('lap_rap', 'Lắp ráp', 'unit'),
  muc('bao_bi', 'Bao bì & tem nhãn', 'unit'),
  muc('dong_goi', 'Đóng gói', 'unit'),
  muc('hoan_thien', 'Hoàn thiện', 'unit'),
]
const xep = (codes: string[] | null) => theoThuTu(DM, codes ?? [])

describe('doiCho — nút ↑ ↓', () => {
  it('đổi chỗ với công đoạn liền trên / dưới', () => {
    expect(doiCho(DM, 'mai', -1)?.slice(0, 5)).toEqual([
      'phoi',
      'han',
      'mai',
      'nguoi',
      'son',
    ])
    expect(doiCho(DM, 'mai', 1)?.slice(3, 5)).toEqual(['son', 'mai'])
  })

  it('đầu / cuối danh mục thì không nhích', () => {
    expect(doiCho(DM, 'phoi', -1)).toBeNull()
    expect(doiCho(DM, 'hoan_thien', 1)).toBeNull()
    expect(doiCho(DM, 'khong_co', 1)).toBeNull()
  })

  it('bỏ qua công đoạn đã ngừng dùng nằm giữa; công đoạn ngừng dùng không nhích', () => {
    const ds = [DM[0], muc('cu', 'Cũ', 'part', false), DM[1]]
    expect(doiCho(ds, 'han', -1)).toEqual(['han', 'cu', 'phoi'])
    expect(doiCho(ds, 'cu', 1)).toBeNull()
  })
})

describe('chenSau — "Đứng sau" khi thêm công đoạn', () => {
  const codes = DM.map((s) => s.code)
  it('chèn ngay sau công đoạn chọn', () => {
    expect(chenSau(codes, 'dan_giay', 'son').slice(4, 7)).toEqual([
      'son',
      'dan_giay',
      'moc',
    ])
  })
  it('không chọn / mã không có → cuối danh mục', () => {
    expect(chenSau(codes, 'qc', null).at(-1)).toBe('qc')
    expect(chenSau(codes, 'qc', 'khong_co').at(-1)).toBe('qc')
  })
})

describe('lyDoThuTu — thứ tự nào dùng được', () => {
  it('đổi chỗ trong cùng chặng: được', () => {
    expect(lyDoThuTu(DM, xep(doiCho(DM, 'mai', -1)))).toBeNull()
    expect(lyDoThuTu(DM, xep(doiCho(DM, 'bao_bi', 1)))).toBeNull()
  })

  it('đưa công đoạn đếm cụm lên trước Hàn: công đoạn ghép đổi → chặn', () => {
    const sau = xep([
      'phoi',
      'son',
      'han',
      'nguoi',
      'mai',
      ...DM.slice(5).map((s) => s.code),
    ])
    expect(lyDoThuTu(DM, sau)).toMatch(/Sơn sẽ thành công đoạn ghép thay Hàn/)
  })

  it('đưa Lắp ráp lên trên May: May đứng sau chặng thành phẩm → chặn', () => {
    const r = lyDoThuTu(DM, xep(doiCho(DM, 'lap_rap', -1)))
    expect(r).toMatch(/May \(nệm\/bọc\) đếm theo chi tiết không đứng sau Lắp ráp/)
  })

  it('thêm Dán giấy đếm cụm ngay sau Sơn: được', () => {
    const moi = [...DM, muc('dan_giay', 'Dán giấy', 'cluster')]
    const sau = theoThuTu(
      moi,
      chenSau(
        DM.map((s) => s.code),
        'dan_giay',
        'son',
      ),
    )
    expect(lyDoThuTu(DM, sau)).toBeNull()
  })

  it('thêm công đoạn đếm cụm trước Hàn, hoặc đếm chi tiết vào cuối: chặn', () => {
    const cum = [...DM, muc('cat', 'Cắt', 'cluster')]
    expect(
      lyDoThuTu(
        DM,
        theoThuTu(
          cum,
          chenSau(
            DM.map((s) => s.code),
            'cat',
            'phoi',
          ),
        ),
      ),
    ).toMatch(/công đoạn ghép/)
    const ct = [...DM, muc('qc', 'Kiểm tra', 'part')]
    expect(
      lyDoThuTu(
        DM,
        theoThuTu(
          ct,
          chenSau(
            DM.map((s) => s.code),
            'qc',
            null,
          ),
        ),
      ),
    ).toMatch(/không đứng sau Lắp ráp/)
  })

  it('công đoạn đã ngừng dùng không bị xét', () => {
    const ds = [...DM, muc('cu', 'Cũ', 'part', false)]
    expect(lyDoThuTu(ds, ds)).toBeNull()
  })
})
