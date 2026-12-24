import { describe, expect, it } from 'vitest'
import {
  cauApChung,
  cauQuyDoi,
  cauXoaDong,
  chanDvtRieng,
  chanTrung,
  chuNguon,
  chuOQuyDoi,
  chuRa,
  chuThemDong,
  chuXoaDong,
  demRa,
  docODong,
  dongRaKe,
  dongTrung,
  gioGonVn,
  khongSoViTrongSo,
  laChuThem,
  maCuaNhap,
  oCoChu,
  oQuyDoi,
  oRong,
  oTuTruong,
  raLocHopLe,
  soanDoiMa,
  soanDoiTruong,
  tenDvtMua,
  thuocRa,
  TRUONG_CHUNG,
  TRUONG_RONG,
  truongCua,
  xepTraMa,
  type TruongDong,
} from './bang-ke-mua-sua'
import type { VtlMaDong } from './vat-tu-theo-lenh'

const ma = (code: string, x: Partial<VtlMaDong> = {}): VtlMaDong => ({
  id: code,
  code,
  ten: code,
  dvt: 'Con',
  spec: null,
  goiY: false,
  ton: 0,
  dat: 0,
  ...x,
})

describe('ô lọc Rà', () => {
  const ds = [
    { daRa: false, coHoi: true, ma: [ma('NK-0004', { goiY: true })], dm: 8 },
    { daRa: true, coHoi: true, ma: [ma('NK-0011')], dm: 8 },
    { daRa: false, coHoi: false, ma: [], dm: null },
    { daRa: false, coHoi: false, ma: [ma('PKN0394')], dm: 4 },
  ]

  it('đếm và lọc bằng một vị từ — số trên ô bằng số dòng nhận được', () => {
    const dem = demRa(ds)
    expect(dem).toEqual({ chua_ra: 3, can_hoi: 1, chua_ma: 2, trong_dm: 1, da_ra: 1 })
    for (const k of Object.keys(dem) as (keyof typeof dem)[])
      expect(ds.filter((d) => thuocRa(d, k)).length).toBe(dem[k])
  })

  it('chưa rà + đã rà phủ đủ mọi dòng', () => {
    const dem = demRa(ds)
    expect(dem.chua_ra + dem.da_ra).toBe(ds.length)
  })

  it('mã máy gợi ý chưa ai chọn thì vẫn là chưa có mã', () => {
    expect(thuocRa(ds[0], 'chua_ma')).toBe(true)
    expect(thuocRa(ds[3], 'chua_ma')).toBe(false)
  })

  it('câu hỏi của dòng đã rà không còn là việc', () => {
    expect(thuocRa(ds[1], 'can_hoi')).toBe(false)
  })

  it('đọc ô lọc từ URL: chữ lạ thì bỏ', () => {
    expect(raLocHopLe('chua_ma')).toBe('chua_ma')
    expect(raLocHopLe('x')).toBeNull()
    expect(raLocHopLe(undefined)).toBeNull()
  })
})

describe('dongRaKe', () => {
  const ds = [
    { id: 'a', daRa: true },
    { id: 'b', daRa: false },
    { id: 'c', daRa: true },
    { id: 'd', daRa: false },
  ]
  it('lấy dòng chưa rà đứng sau; hết thì vòng lại đầu', () => {
    expect(dongRaKe(ds, 'b')).toBe('d')
    expect(dongRaKe(ds, 'd')).toBe('b')
    expect(dongRaKe(ds, 'a')).toBe('b')
  })
  it('không tính chính dòng đang đứng; hết dòng chưa rà thì null', () => {
    expect(dongRaKe([{ id: 'a', daRa: false }], 'a')).toBeNull()
    expect(dongRaKe([{ id: 'a', daRa: true }], 'a')).toBeNull()
  })
  it('dòng đang đứng không còn trong danh sách (bị ô lọc ẩn): lấy dòng chưa rà đầu tiên', () => {
    expect(dongRaKe(ds, 'z')).toBe('b')
  })
})

describe('soanDoiMa', () => {
  const truoc = [ma('NK-0004', { goiY: true }), ma('BUL0260')]

  it('gắn mã mới, chọn mã gợi ý, bỏ mã — ra việc phải ghi và câu kể lại', () => {
    expect(
      soanDoiMa({
        truoc,
        them: [
          { id: 'NK-0004', code: 'NK-0004' },
          { id: 'NK-0566', code: 'NK-0566' },
        ],
        bo: ['BUL0260'],
      }),
    ).toEqual({
      gan: ['NK-0004', 'NK-0566'],
      go: ['BUL0260'],
      chu: ['Chọn mã gợi ý NK-0004', 'Gắn mã NK-0566', 'Bỏ mã BUL0260'],
    })
  })

  it('mã đã chọn sẵn mà thêm lần nữa, mã không có mà bỏ: không thành việc', () => {
    expect(
      soanDoiMa({ truoc, them: [{ id: 'BUL0260', code: 'BUL0260' }], bo: ['XX'] }),
    ).toEqual({ gan: [], go: [], chu: [] })
  })

  it('bỏ mã gợi ý ghi rõ là mã gợi ý', () => {
    expect(soanDoiMa({ truoc, them: [], bo: ['NK-0004'] }).chu).toEqual([
      'Bỏ mã gợi ý NK-0004',
    ])
  })

  it('cùng một mã vừa thêm vừa bỏ: giữ việc thêm; lặp lại thì chỉ tính một lần', () => {
    expect(
      soanDoiMa({
        truoc: [],
        them: [
          { id: 'A', code: 'A' },
          { id: 'A', code: 'A' },
        ],
        bo: ['A'],
      }),
    ).toEqual({ gan: ['A'], go: [], chu: ['Gắn mã A'] })
  })

  it('áp cùng lượt sửa sang dòng của sản phẩm khác: mỗi dòng ra việc của riêng nó', () => {
    const luot = { them: [{ id: 'NK-0004', code: 'NK-0004' }], bo: ['BUL0260'] }
    // Dòng kia đã có NK-0004, không có BUL0260 → không có gì phải ghi.
    expect(soanDoiMa({ truoc: [ma('NK-0004')], ...luot }).chu).toEqual([])
    // Dòng trống → chỉ gắn.
    expect(soanDoiMa({ truoc: [], ...luot })).toEqual({
      gan: ['NK-0004'],
      go: [],
      chu: ['Gắn mã NK-0004'],
    })
  })
})

describe('chuRa', () => {
  it('chỉ kể khi dấu đã rà thật sự đổi', () => {
    expect(chuRa(false, true)).toBe('Đã rà')
    expect(chuRa(true, false)).toBe('Bỏ đã rà')
    expect(chuRa(true, true)).toBeNull()
    expect(chuRa(false, null)).toBeNull()
  })
})

describe('xepTraMa', () => {
  it('mã gợi ý đứng đầu, rồi mã đã đặt cho lệnh, phần còn lại giữ thứ tự máy chủ', () => {
    const kq = ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id }))
    expect(
      xepTraMa(kq, new Set(['D']), { C: 20000, E: 5, B: 0 }).map((x) => x.id),
    ).toEqual(['D', 'C', 'E', 'A', 'B'])
  })
})

describe('cauQuyDoi', () => {
  it('dòng có quy đổi: nói theo đơn vị mua', () => {
    expect(
      cauQuyDoi({ dvt: 'cái', quyDoi: 104, dvtMua: 'Bì (104 sợi)', ma: [ma('BB-0119')] }),
    ).toEqual(['1 Bì = 104 cái'])
    expect(cauQuyDoi({ dvt: 'm', quyDoi: 57.15, dvtMua: 'Cuộn', ma: [] })).toEqual([
      '1 Cuộn = 57,15 m',
    ])
  })

  it('chưa có quy đổi mà mã tính theo đơn vị khác: nói máy đang so một đổi một', () => {
    expect(
      cauQuyDoi({
        dvt: 'cái',
        quyDoi: null,
        dvtMua: null,
        ma: [ma('NK-0004'), ma('NK-0011'), ma('BB-1', { dvt: 'Bì' })],
      }),
    ).toEqual(['1 Con = 1 cái', '1 Bì = 1 cái'])
  })

  it('cùng đơn vị (không kể hoa thường), mã gợi ý, mã không ghi đơn vị: không nói gì', () => {
    expect(
      cauQuyDoi({
        dvt: 'cái',
        quyDoi: null,
        dvtMua: null,
        ma: [
          ma('A', { dvt: 'Cái' }),
          ma('B', { dvt: 'Con', goiY: true }),
          ma('C', { dvt: null }),
        ],
      }),
    ).toEqual([])
  })

  it('nhận danh sách mã đang soạn thay cho mã đã lưu', () => {
    expect(
      cauQuyDoi({ dvt: 'cái', quyDoi: null, dvtMua: null, ma: [] }, [
        { dvt: 'Con', goiY: false },
      ]),
    ).toEqual(['1 Con = 1 cái'])
  })
})

describe('maCuaNhap', () => {
  it('bỏ mã vừa gỡ, mã gợi ý vừa chọn thành mã đã chọn, thêm mã vừa tra kèm số đã đặt', () => {
    const ds = maCuaNhap(
      [ma('A'), ma('B'), ma('G', { goiY: true })],
      [
        { id: 'G', code: 'G', ten: 'G', dvt: 'Con', ton: 5 },
        { id: 'N', code: 'N', ten: 'Mã mới', dvt: 'Kg', ton: 7 },
      ],
      ['B'],
      { N: 40 },
    )
    expect(ds.map((m) => [m.id, m.goiY, m.moi, m.dat, m.ton])).toEqual([
      ['A', false, false, 0, 0],
      ['G', false, false, 0, 0],
      ['N', false, true, 40, 7],
    ])
  })
})

describe('soanDoiTruong', () => {
  const truoc: TruongDong = {
    ten: 'Dây rút 5 x 400',
    quyCach: null,
    dvt: 'cái',
    dm: 5,
    quyDoi: { so: 104, dvtMua: 'Bì (104 sợi)' },
    khongSo: null,
    ghiChu: 'Hỏi  lại  kho',
  }

  it('không đổi gì, hoặc chỉ khác khoảng trắng: không thành việc', () => {
    expect(soanDoiTruong(truoc, { ...truoc })).toEqual({ doi: {}, chu: [] })
    expect(
      soanDoiTruong(truoc, {
        ten: ' Dây rút  5 x 400 ',
        ghiChu: 'Hỏi lại kho',
        quyCach: '  ',
        quyDoi: { so: 104, dvtMua: 'Bì' },
      }),
    ).toEqual({ doi: {}, chu: [] })
  })

  it('kể từng trường đổi: từ gì sang gì', () => {
    const r = soanDoiTruong(truoc, {
      ten: 'Dây rút nhựa 5x400',
      quyCach: '5x400',
      dm: 6,
      dvt: 'sợi',
      quyDoi: { so: 100, dvtMua: 'Bì' },
      khongSo: 'Dùng chung nhiều lệnh',
      ghiChu: null,
    })
    expect(r.chu).toEqual([
      'Tên: Dây rút 5 x 400 → Dây rút nhựa 5x400',
      'Quy cách: — → 5x400',
      'ĐM / SP 5 → 6',
      'ĐVT cái → sợi',
      'Quy đổi 1 Bì = 104 cái → 1 Bì = 100 sợi',
      'Không so: Dùng chung nhiều lệnh',
      'Xoá ghi chú',
    ])
    expect(r.doi).toEqual({
      ten: 'Dây rút nhựa 5x400',
      quyCach: '5x400',
      dm: 6,
      dvt: 'sợi',
      quyDoi: { so: 100, dvtMua: 'Bì' },
      khongSo: 'Dùng chung nhiều lệnh',
      ghiChu: null,
    })
  })

  it('định mức: trống ↔ số, số lẻ giữ tới 6 chữ số', () => {
    expect(soanDoiTruong(truoc, { dm: null }).chu).toEqual(['ĐM / SP 5 → chưa có'])
    expect(soanDoiTruong({ ...truoc, dm: null }, { dm: 0.114552 }).chu).toEqual([
      'ĐM / SP chưa có → 0,114552',
    ])
    expect(soanDoiTruong({ ...truoc, dm: 0.1 }, { dm: 0.1 + 1e-12 }).chu).toEqual([])
  })

  it('quy đổi và không so: thêm, bỏ, đổi lý do', () => {
    expect(soanDoiTruong(truoc, { quyDoi: null }).chu).toEqual([
      'Bỏ quy đổi 1 Bì = 104 cái',
    ])
    expect(
      soanDoiTruong({ ...truoc, quyDoi: null }, { quyDoi: { so: 250, dvtMua: 'Kg' } })
        .chu,
    ).toEqual(['Quy đổi 1 Kg = 250 cái'])
    const ks = { ...truoc, khongSo: 'File BOM không ghi số lượng' }
    expect(soanDoiTruong(ks, { khongSo: null }).chu).toEqual(['Bỏ không so'])
    expect(soanDoiTruong(ks, { khongSo: 'Dùng chung nhiều lệnh' }).chu).toEqual([
      'Lý do không so: File BOM không ghi số lượng → Dùng chung nhiều lệnh',
    ])
  })

  it('tên và ĐVT trống không bao giờ thành việc ghi', () => {
    expect(soanDoiTruong(truoc, { ten: '  ', dvt: '' })).toEqual({ doi: {}, chu: [] })
  })

  it('dòng của sản phẩm khác chỉ nhận trường chung: đơn vị, quy đổi, không so', () => {
    const khac: TruongDong = { ...truoc, ten: 'Dây rút (băng)', dm: 8, quyDoi: null }
    const r = soanDoiTruong(
      khac,
      { ten: 'Tên mới', dm: 6, dvt: 'sợi', quyDoi: { so: 100, dvtMua: 'Bì' } },
      TRUONG_CHUNG,
    )
    expect(r.doi).toEqual({ dvt: 'sợi', quyDoi: { so: 100, dvtMua: 'Bì' } })
    expect(r.chu).toEqual(['ĐVT cái → sợi', 'Quy đổi 1 Bì = 100 sợi'])
  })

  it('truongCua đọc dòng của lưới', () => {
    expect(
      truongCua({
        ten: 'A',
        quyCach: '40*40',
        dvt: 'cái',
        dm: 4,
        quyDoi: 104,
        dvtMua: 'Bì (104 sợi)',
        khongSo: null,
        ghiChu: null,
      }),
    ).toEqual({
      ten: 'A',
      quyCach: '40*40',
      dvt: 'cái',
      dm: 4,
      quyDoi: { so: 104, dvtMua: 'Bì (104 sợi)' },
      khongSo: null,
      ghiChu: null,
    })
    expect(tenDvtMua('Cuộn 22,86 m')).toBe('Cuộn')
    expect(tenDvtMua(null)).toBe('đơn vị mua')
  })
})

describe('ô nhập của ngăn sửa', () => {
  const truoc: TruongDong = {
    ten: 'Tán rút M6x15',
    quyCach: null,
    dvt: 'cái',
    dm: 8,
    quyDoi: null,
    khongSo: null,
    ghiChu: null,
  }
  const con = { code: 'NK-0004', dvt: 'Con', goiY: false }
  const doc = (
    o: Partial<ReturnType<typeof oTuTruong>>,
    t: TruongDong = truoc,
    dsMa: (typeof con)[] = [],
  ) => {
    const day = { ...oTuTruong(t), ...o }
    return docODong(day, t, oQuyDoi(t, dsMa, day.dvt))
  }

  it('mở ngăn rồi lưu ngay: không trường nào bị coi là đổi — kể cả số lẻ dài, chữ thừa khoảng trắng', () => {
    const ds: TruongDong[] = [
      truoc,
      { ...truoc, dm: 0.114552, ghiChu: 'Hỏi  lại\nkho', quyCach: ' 40*40 ' },
      { ...truoc, dm: null, khongSo: 'File BOM không ghi số lượng' },
      { ...truoc, dvt: 'dây', quyDoi: { so: 57.15, dvtMua: 'Cuộn 22,86 m' } },
    ]
    for (const t of ds) {
      for (const dsMa of [[], [con]]) {
        const r = doc({}, t, dsMa)
        expect(r.chan).toEqual([])
        expect(soanDoiTruong(t, r.sau).chu).toEqual([])
      }
    }
  })

  it('định mức: số kiểu Việt, trống là chưa có; chữ sai và số âm thì chặn, giữ số đang lưu', () => {
    expect(doc({ dm: '1,5' }).sau.dm).toBe(1.5)
    expect(doc({ dm: '1.390' }).sau.dm).toBe(1390)
    expect(doc({ dm: ' ' }).sau.dm).toBeNull()
    expect(doc({ dm: '0' }).sau.dm).toBe(0)
    const sai = doc({ dm: '4,,2' })
    expect(sai.chan).toEqual([{ o: 'dm', chu: 'ĐM / SP “4,,2” không phải số.' }])
    expect(sai.sau.dm).toBe(8)
    expect(doc({ dm: '-1' }).chan).toEqual([
      { o: 'dm', chu: 'ĐM / SP không được nhỏ hơn 0.' },
    ])
  })

  it('thiếu tên, thiếu ĐVT: một câu, nhảy tới ô thiếu đầu tiên', () => {
    expect(doc({ ten: ' ', dvt: '' }).chan).toEqual([
      { o: 'ten', chu: 'Còn thiếu: tên vật tư, ĐVT.', nhe: true },
    ])
    expect(doc({ dvt: ' ' }).chan).toEqual([
      { o: 'dvt', chu: 'Còn thiếu: ĐVT.', nhe: true },
    ])
  })

  it('dòng quy đổi: chỉ bày khi đã có quy đổi hoặc có mã đã chọn khác đơn vị', () => {
    expect(oQuyDoi(truoc, [], 'cái')).toBeNull()
    expect(oQuyDoi(truoc, [{ ...con, dvt: 'Cái' }], 'cái')).toBeNull()
    expect(oQuyDoi(truoc, [{ ...con, goiY: true }], 'cái')).toBeNull()
    expect(oQuyDoi(truoc, [con], 'cái')).toEqual({
      dvtMua: 'Con',
      maKhac: { code: 'NK-0004', dvt: 'Con' },
    })
    const coQd = { ...truoc, quyDoi: { so: 104, dvtMua: 'Bì (104 sợi)' } }
    expect(oQuyDoi(coQd, [], 'cái')).toEqual({ dvtMua: 'Bì', maKhac: null })
    // người rà đổi ĐVT của dòng cho trùng mã thì dòng quy đổi hết lý do
    expect(oQuyDoi(truoc, [con], 'con')).toBeNull()
  })

  it('chưa có quy đổi: ô bày 1 và KHÔNG ghi gì; gõ số khác thì ghi theo đơn vị của mã', () => {
    expect(chuOQuyDoi({ quyDoi: null }, truoc)).toBe('1')
    expect(doc({}, truoc, [con]).sau.quyDoi).toBeNull()
    expect(doc({ quyDoi: '1' }, truoc, [con]).sau.quyDoi).toBeNull()
    expect(doc({ quyDoi: '250' }, truoc, [{ ...con, dvt: 'Kg' }]).sau.quyDoi).toEqual({
      so: 250,
      dvtMua: 'Kg',
    })
  })

  it('đã có quy đổi: số không đổi thì giữ nguyên bản lưu; đổi số thì viết lại tên đơn vị mua', () => {
    const t = { ...truoc, quyDoi: { so: 104, dvtMua: 'Bì (104 sợi)' } }
    const bi = { code: 'BB-0119', dvt: 'Bì', goiY: false }
    expect(chuOQuyDoi({ quyDoi: null }, t)).toBe('104')
    expect(doc({}, t, [bi]).sau.quyDoi).toBe(t.quyDoi)
    expect(doc({ quyDoi: '100' }, t, [bi]).sau.quyDoi).toEqual({ so: 100, dvtMua: 'Bì' })
    expect(doc({ quyDoi: '1' }, t, [bi]).sau.quyDoi).toEqual({ so: 1, dvtMua: 'Bì' })
  })

  it('ô quy đổi trống: có mã khác đơn vị thì chặn, không thì là bỏ quy đổi; số sai thì chặn', () => {
    const t = { ...truoc, quyDoi: { so: 104, dvtMua: 'Bì (104 sợi)' } }
    const bi = { code: 'BB-0119', dvt: 'Bì', goiY: false }
    expect(doc({ quyDoi: '' }, t, [bi]).chan).toEqual([
      {
        o: 'quyDoi',
        chu: 'Mã BB-0119 tính theo Bì, dòng tính theo cái: nhập số cái trong một Bì.',
      },
    ])
    expect(doc({ quyDoi: '' }, t, []).sau.quyDoi).toBeNull()
    expect(doc({ quyDoi: '0' }, t, [bi]).chan).toEqual([
      { o: 'quyDoi', chu: 'Quy đổi “0” phải là số lớn hơn 0.' },
    ])
    expect(doc({ quyDoi: 'abc' }, t, [bi]).sau.quyDoi).toBe(t.quyDoi)
  })

  it('không so: bỏ tick là có so; đã tick thì phải có lý do', () => {
    expect(doc({ khongSo: true, lyDo: 'Dùng chung nhiều lệnh' }).sau.khongSo).toBe(
      'Dùng chung nhiều lệnh',
    )
    const thieu = doc({ khongSo: true, lyDo: '' })
    expect(thieu.chan).toEqual([{ o: 'lyDo', chu: 'Đã tick “Không so”: chọn lý do.' }])
    expect(thieu.sau.khongSo).toBeNull()
    const ks = { ...truoc, khongSo: 'Mua theo tấm' }
    expect(doc({ khongSo: false }, ks).sau.khongSo).toBeNull()
  })

  it('không so chỉ vì bảng kê không ghi số: nhận ra để bỏ tick khi vừa có định mức', () => {
    expect(
      khongSoViTrongSo({ ...truoc, dm: null, khongSo: 'File BOM không ghi số lượng' }),
    ).toBe(true)
    expect(khongSoViTrongSo({ ...truoc, dm: null, khongSo: 'Mua theo tấm' })).toBe(false)
    expect(
      khongSoViTrongSo({ ...truoc, dm: 4, khongSo: 'File BOM không ghi số lượng' }),
    ).toBe(false)
  })

  it('vật tư dùng chung: đổi ĐVT riêng một dòng thì chặn, nói đơn vị của các dòng còn lại', () => {
    expect(chanDvtRieng(undefined, ['cái', 'cái'])).toBeNull()
    expect(chanDvtRieng('Cái', ['cái', 'cái '])).toBeNull()
    expect(chanDvtRieng('bộ', ['cái', 'Cái'])).toEqual({
      o: 'dvt',
      chu: 'ĐVT “bộ” khác các dòng còn lại của vật tư này (“cái”, “Cái”): tích ô áp cho cả vật tư, hoặc giữ “cái”, “Cái”.',
    })
  })

  it('chữ của ô tick áp cho cả vật tư: nói đúng những gì sẽ áp', () => {
    expect(cauApChung({ gan: 0, go: 0, truong: {} })).toBe('Gắn mã cho')
    expect(cauApChung({ gan: 1, go: 0, truong: {} })).toBe('Gắn mã cho')
    expect(cauApChung({ gan: 0, go: 2, truong: {} })).toBe('Bỏ mã ở')
    expect(cauApChung({ gan: 1, go: 1, truong: {} })).toBe('Gắn và bỏ mã ở')
    expect(
      cauApChung({ gan: 1, go: 0, truong: { quyDoi: { so: 104, dvtMua: 'Bì' } } }),
    ).toBe('Gắn mã, ghi quy đổi cho')
    expect(cauApChung({ gan: 0, go: 0, truong: { dvt: 'sợi', khongSo: null } })).toBe(
      'Đổi ĐVT, bỏ “Không so” cho',
    )
    expect(cauApChung({ gan: 0, go: 1, truong: { quyDoi: null } })).toBe(
      'Bỏ mã, bỏ quy đổi cho',
    )
  })
})

describe('thêm vật tư (bước 3)', () => {
  it('ngăn vừa mở: còn thiếu tên và ĐVT, chưa có chữ nào để giữ', () => {
    const o = oRong()
    expect(oCoChu(o)).toBe(false)
    expect(docODong(o, TRUONG_RONG, null).chan).toEqual([
      { o: 'ten', chu: 'Còn thiếu: tên vật tư, ĐVT.', nhe: true },
    ])
    expect(oCoChu({ ...o, ghiChu: ' x ' })).toBe(true)
    expect(oCoChu({ ...o, khongSo: true })).toBe(true)
  })

  it('gõ đủ tên + ĐVT là lưu được; định mức trống vẫn lưu, số kiểu Việt đọc đúng', () => {
    const o = { ...oRong(), ten: '  Foam ống  phi 40 ', dvt: 'cái', dm: '0,25' }
    const kq = docODong(o, TRUONG_RONG, null)
    expect(kq.chan).toEqual([])
    expect(kq.sau).toEqual({
      ...TRUONG_RONG,
      ten: 'Foam ống phi 40',
      dvt: 'cái',
      dm: 0.25,
    })
    expect(docODong({ ...o, dm: '' }, TRUONG_RONG, null)).toMatchObject({
      chan: [],
      sau: { dm: null },
    })
  })

  it('dòng trùng: cùng tên VÀ cùng quy cách, không kể hoa thường và khoảng trắng', () => {
    const ds = [
      { id: 'a', ten: 'Nẹp V carton', quyCach: '580' },
      { id: 'b', ten: 'Nẹp V carton', quyCach: '720*50*50' },
      { id: 'c', ten: 'Tán rút M6x15', quyCach: null },
    ]
    expect(dongTrung(ds, ' nẹp  v CARTON ', '580')?.id).toBe('a')
    expect(dongTrung(ds, 'Nẹp V carton', '600')).toBeNull()
    expect(dongTrung(ds, 'Nẹp V carton', null)).toBeNull()
    expect(dongTrung(ds, 'tán rút m6x15', '')?.id).toBe('c')
    expect(dongTrung(ds, '  ', null)).toBeNull()
    expect(chanTrung(ds[0])).toEqual({
      o: 'ten',
      chu: 'Sản phẩm đã có dòng “Nẹp V carton” quy cách 580: sửa dòng đó, không thêm dòng mới.',
    })
    expect(chanTrung(ds[2]).chu).toBe(
      'Sản phẩm đã có dòng “Tán rút M6x15”: sửa dòng đó, không thêm dòng mới.',
    )
  })

  it('nhật ký lượt thêm kể nhóm và mọi thứ đã gõ; lịch sử nhận ra đó là lượt thêm', () => {
    const t: TruongDong = {
      ten: 'Foam ống phi 40mm',
      quyCach: 'dày 2mm',
      dvt: 'cái',
      dm: 4,
      quyDoi: { so: 100, dvtMua: 'Bì' },
      khongSo: null,
      ghiChu: 'hỏi lại chị Nga',
    }
    const chu = chuThemDong('NGŨ KIM', t, ['NK-0004'])
    expect(chu).toEqual([
      'Thêm dòng · NGŨ KIM',
      'Quy cách dày 2mm',
      'ĐM / SP 4 cái',
      'Quy đổi 1 Bì = 100 cái',
      'Mã NK-0004',
      'Ghi chú: hỏi lại chị Nga',
    ])
    expect(laChuThem(chu)).toBe(true)
    expect(laChuThem(['Tên: A → B'])).toBe(false)
    expect(laChuThem([])).toBe(false)
    expect(chuThemDong('XỐP', { ...TRUONG_RONG, ten: 'Xốp', dvt: 'tấm' }, [])).toEqual([
      'Thêm dòng · XỐP',
      'Chưa có định mức, ĐVT tấm',
    ])
  })
})

describe('xoá dòng (bước 3)', () => {
  it('nhật ký lượt xoá chụp đủ nội dung dòng để gõ lại được', () => {
    expect(
      chuXoaDong(
        'NGŨ KIM',
        {
          ten: 'Foam ống phi 40mm',
          quyCach: null,
          dvt: 'cái',
          dm: 4,
          quyDoi: null,
          khongSo: 'Dùng chung nhiều lệnh',
          ghiChu: null,
        },
        ['NK-0004', 'NK-0005'],
      ),
    ).toEqual([
      'Xoá dòng · NGŨ KIM',
      'ĐM / SP 4 cái',
      'Không so: Dùng chung nhiều lệnh',
      'Mã NK-0004, NK-0005',
    ])
  })

  it('câu hỏi lại: xoá gì khỏi bảng kê nào, số cần của lệnh giảm bao nhiêu', () => {
    const c = cauXoaDong({
      ten: 'Foam ống phi 40mm, dày 2mm',
      sp: 'Ghế xoay',
      canSp: 35840,
      dvt: 'cái',
      coSo: true,
      donMatDong: 0,
    })
    expect(c.hoi).toBe('Xoá “Foam ống phi 40mm, dày 2mm” khỏi bảng kê của Ghế xoay?')
    expect(`${c.dau}${c.so ?? ''}${c.duoi}`).toBe(
      'Cần của lệnh giảm 35.840 cái · lịch sử giữ lại dòng',
    )
  })

  it('dòng cuối cùng của vật tư đã có đơn: nói đơn sẽ sang “Đơn ngoài bảng kê”', () => {
    const c = cauXoaDong({
      ten: 'Tán rút M6x15',
      sp: 'Ghế xoay',
      canSp: 71680,
      dvt: 'cái',
      coSo: true,
      donMatDong: 2,
    })
    expect(`${c.dau}${c.so ?? ''}${c.duoi}`).toBe(
      'Cần của lệnh giảm 71.680 cái · 2 đơn đã đặt sang “Đơn ngoài bảng kê” · lịch sử giữ lại dòng',
    )
  })

  it('vật tư đang không so, hoặc dòng trống định mức: số cần của lệnh không đổi', () => {
    for (const x of [
      { canSp: 100, coSo: false },
      { canSp: null, coSo: false },
      { canSp: null, coSo: true },
    ]) {
      const c = cauXoaDong({ ten: 'Gỗ', sp: 'Bàn', dvt: 'tấm', donMatDong: 0, ...x })
      expect(c.so).toBeNull()
      expect(`${c.dau}${c.duoi}`).toBe('Số cần của lệnh không đổi · lịch sử giữ lại dòng')
    }
  })
})

describe('gioGonVn', () => {
  it('đổi sang giờ Việt Nam, dạng dd/mm hh:mm', () => {
    expect(gioGonVn('2026-12-23T03:41:00+00:00')).toBe('23/12 10:41')
    expect(gioGonVn('2026-12-22T17:05:09.123456+00:00')).toBe('23/12 00:05')
  })
  it('trống hoặc hỏng thì trả rỗng', () => {
    expect(gioGonVn(null)).toBe('')
    expect(gioGonVn('không phải ngày')).toBe('')
  })
})

describe('chuNguon', () => {
  it('kể cách dòng bảng kê được tạo', () => {
    expect(chuNguon('file_bom')).toBe('Nạp từ file BOM')
    expect(chuNguon('po')).toBe('Lấy từ đơn mua')
    expect(chuNguon('manual')).toBe('Thêm tay')
    expect(chuNguon(null)).toBe('Thêm tay')
  })
})
