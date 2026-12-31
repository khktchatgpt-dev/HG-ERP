import { boSo0, khopDuoiTen } from './ghep-ten'

/**
 * TAB "MÃ MÁY CHƯA GHÉP" Ở HỒ SƠ NHÂN VIÊN (B1 bản vẽ 15/12/2026, Q1) — hàm thuần, không chạm DB.
 *
 * Đo 15/12: 43 mã quẹt trong 45 ngày mà chưa thuộc hồ sơ nào; 8 mã quẹt nhiều nhất KHÔNG trùng
 * tên ai (mã 7019: 106 lượt) — người đi làm thật, lượt chưa vào bảng công. Mỗi dòng nói sẵn việc
 * nên làm: số máy đã là MÃ của một hồ sơ (cùng số, khác máy) → ghép vào người đó; tên máy khớp
 * đuôi họ tên → gợi ý; không gì khớp → lập hồ sơ mới từ chính mã đó.
 */

export type NguoiNgan = { id: string; code: string; hoTen: string }

export type DongMaChuaGhep = {
  /** id dòng `hr_device_users` */
  id: string
  may: string
  ma: string
  ten: string | null
  luot: number
  /** 'YYYY-MM-DD' — quẹt đầu / cuối trong cửa sổ đếm */
  dau: string
  cuoi: string
  /**
   * Quẹt đầu rơi vào sát mép cửa sổ đếm → người này đã đi làm TỪ TRƯỚC, "quẹt đầu" không phải
   * ngày vào làm (vụ 15/12: mã 7019 quẹt từ ngày thứ 2 của cửa sổ, 106 lượt). Hộp Tuyển vào
   * khi đó để trống ngày vào cho Nhân sự gõ, không điền một ngày sai.
   */
  coTruoc: boolean
  /**
   * Hồ sơ có MÃ NV trùng số máy VÀ tên máy khớp. Chỉ trùng số thì không tính: ID máy mới
   * (1–143) trùng mã cũ của người khác — ID 5 và mã cũ 5 là hai người (31/12/2026).
   */
  trungMa: NguoiNgan | null
  /** Người đang làm có họ tên khớp đuôi với tên máy (tối đa 3). */
  goiY: NguoiNgan[]
}

type MaVao = {
  id: string
  device_id: string
  device_user_id: string
  name_on_device: string | null
  employee_id: string | null
}
type NvVao = { id: string; code: string; full_name: string; active: boolean }
type LuotVao = { device_id: string; device_user_id: string; ngay: string }

export function maChuaGhep(
  dus: MaVao[],
  nvs: NvVao[],
  luot: LuotVao[],
  nhanMay: (deviceId: string) => string,
  /** 'YYYY-MM-DD': quẹt đầu từ ngày này trở về trước thì coi là đã làm từ trước cửa sổ. */
  mepCuaSo = '',
): DongMaChuaGhep[] {
  const khoa = (x: { device_id: string; device_user_id: string }) =>
    `${x.device_id}|${x.device_user_id}`
  const chua = new Map(dus.filter((u) => !u.employee_id).map((u) => [khoa(u), u]))
  const dem = new Map<string, { luot: number; dau: string; cuoi: string }>()
  for (const l of luot) {
    const k = khoa(l)
    if (!chua.has(k)) continue
    const x = dem.get(k) ?? { luot: 0, dau: l.ngay, cuoi: l.ngay }
    x.luot++
    if (l.ngay < x.dau) x.dau = l.ngay
    if (l.ngay > x.cuoi) x.cuoi = l.ngay
    dem.set(k, x)
  }
  const ngan = (e: NvVao): NguoiNgan => ({ id: e.id, code: e.code, hoTen: e.full_name })
  const theoMa = new Map(nvs.map((e) => [boSo0(e.code), e]))
  const dangLam = nvs.filter((e) => e.active)
  return [...dem.entries()]
    .map(([k, x]) => {
      const u = chua.get(k)!
      const cungSo = theoMa.get(boSo0(u.device_user_id))
      const tm =
        cungSo && khopDuoiTen(cungSo.full_name, u.name_on_device) ? cungSo : undefined
      return {
        id: u.id,
        may: nhanMay(u.device_id),
        ma: u.device_user_id,
        ten: u.name_on_device,
        ...x,
        coTruoc: x.dau <= mepCuaSo,
        trungMa: tm ? ngan(tm) : null,
        goiY: tm
          ? []
          : dangLam
              .filter((e) => khopDuoiTen(e.full_name, u.name_on_device))
              .slice(0, 3)
              .map(ngan),
      }
    })
    .sort(
      (a, b) =>
        b.cuoi.localeCompare(a.cuoi) ||
        b.luot - a.luot ||
        a.ma.localeCompare(b.ma, 'vi', { numeric: true }),
    )
}
