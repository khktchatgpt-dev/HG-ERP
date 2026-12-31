import { describe, expect, it } from 'vitest'
import { choNguoiTiep, formTrong, goiTuyen, kiemTuyen, type FormTuyen } from './tuyen-vao'

const f0 = formTrong({ ngayVao: '02/11/2026', caId: 'ca-ngay' })
const du: FormTuyen = {
  ...f0,
  ma: 'HG-26051',
  ten: 'Trần Thị Mỹ Duyên',
  boPhan: 'Tổ Hoàn Thiện Xưởng 2',
  chucVu: 'Công nhân hoàn thiện',
  gioiTinh: 'female',
  ngaySinh: '14/03/2001',
  cccd: '052 301 004 417',
  dienThoai: '0905.123.456',
  choO: 'Khu phố 3',
}

describe('kiểm hộp Tuyển vào', () => {
  it('đủ ba ô bắt buộc + mã → lưu được, không còn ô trống', () => {
    expect(kiemTuyen(du, ['15', '62'], true)).toEqual({ chan: [], trong: [] })
  })
  it('thiếu ô bắt buộc → chặn theo thứ tự trên hộp (mã, họ tên, bộ phận, ngày vào)', () => {
    const k = kiemTuyen(f0, [], true)
    expect(k.chan.map((x) => x.o)).toEqual(['ma', 'ten', 'boPhan'])
    expect(kiemTuyen({ ...du, ngayVao: '' }, [], true).chan.map((x) => x.o)).toEqual([
      'ngayVao',
    ])
  })
  it('mã HG đã có người (kể cả gõ thiếu gạch, chữ thường) → chặn', () => {
    expect(
      kiemTuyen({ ...du, ma: 'hg 26051' }, ['HG-26051'], true).chan[0].loi,
    ).toContain('đã có người')
  })
  it('gõ ID máy vào ô mã nhân viên → chặn, nói dạng đúng', () => {
    expect(kiemTuyen({ ...du, ma: '32' }, [], true).chan[0].loi).toContain('HG-26051')
  })
  it('Không chấm công vẫn phải có mã HG; quẹt máy mà chưa có ID thì vẫn lưu', () => {
    const k = { ...du, khongCham: true, ma: '' }
    expect(kiemTuyen(k, [], true).chan.map((x) => x.o)).toEqual(['ma'])
    expect(kiemTuyen({ ...du, idMay: [] }, [], true).chan).toEqual([])
  })
  it('ô cá nhân trống → chỉ nói ra (lưu được); sai định dạng → chặn', () => {
    const k = kiemTuyen({ ...du, dienThoai: '', ngaySinh: '' }, [], true)
    expect(k.chan).toEqual([])
    expect(k.trong).toEqual(['ngaySinh', 'dienThoai'])
    const s = kiemTuyen({ ...du, cccd: '05230100441' }, [], true)
    expect(s.chan.map((x) => x.o)).toEqual(['cccd'])
  })
  it('không có quyền thông tin riêng → bỏ qua cả nhóm cá nhân', () => {
    expect(kiemTuyen({ ...du, cccd: 'sai', dienThoai: '' }, [], false)).toEqual({
      chan: [],
      trong: [],
    })
  })
})

describe('gói gửi lên', () => {
  it('chuẩn hoá ngày ISO, CCCD / SĐT chỉ chữ số; bỏ ô trống', () => {
    const g = goiTuyen(
      { ...du, choO: '', ma: 'hg26051', idMay: ['cu-7048', 'moi-32'] },
      true,
    )
    expect(g).toMatchObject({
      khong_cham: false,
      code: 'HG-26051',
      device_user_ids: ['cu-7048', 'moi-32'],
      hire_date: '2026-11-02',
      team: 'Tổ Hoàn Thiện Xưởng 2',
      ca_nhan: {
        gender: 'female',
        birth_date: '2001-03-14',
        national_id: '052301004417',
        phone: '0905123456',
      },
    })
    expect(g.ca_nhan).not.toHaveProperty('current_address')
  })
  it('Không chấm công: vẫn gửi mã HG, không ghép ID máy; không quyền riêng: không gửi ca_nhan', () => {
    const g = goiTuyen({ ...du, khongCham: true, idMay: ['du-1'] }, false)
    expect(g.code).toBe('HG-26051')
    expect(g).not.toHaveProperty('device_user_ids')
    expect(g).not.toHaveProperty('ca_nhan')
  })
})

describe('người kế tiếp trong lượt', () => {
  it('giữ bộ phận, chức vụ, ngày vào, ca, kiểu chấm công; xoá người', () => {
    const n = choNguoiTiep({ ...du, khongCham: true, ghiChu: 'x' })
    expect(n).toMatchObject({
      boPhan: du.boPhan,
      chucVu: du.chucVu,
      ngayVao: du.ngayVao,
      caId: du.caId,
      khongCham: true,
      ten: '',
      ma: '',
      cccd: '',
      ghiChu: '',
      idMay: [],
    })
  })
})
