import { sauHonTruoc, soGop, type HangDem, type SoGop } from './dem-gop-dot'
import { NGAY_LAU, ngayODiem, type SoPhuongAn } from './gia-cong-so'
import { daGuiNcc, soNgay } from './gd-san-xuat'

/**
 * TIẾN ĐỘ MỘT LỆNH của Giám đốc — luật tính (`/exec/production/[id]`, bản vẽ duyệt
 * 28/12/2026, màn 2). Số đã làm / cần do `khoiLuongOf` đếm; ở đây chỉ kết luận từng mã
 * đang ở đâu, chỗ nào phải soát, đơn mua và hàng gia công nào trễ. Thuần, có test.
 */

export type TdlMa = {
  code: string
  ten: string
  sl: number
  don_vi: string
  /** Số dòng của lệnh mang mã này (một mã nhiều đợt xuất là nhiều dòng). */
  so_dong: number
  /** Trong đó bao nhiêu dòng đã có bảng chi tiết. */
  co_bang: number
  /** Từng cụm / chi tiết của mã, đã gộp mọi đợt xuất. */
  hang: HangDem[]
  ghi_cuoi: string | null
}

export type TdlTinhTrang = {
  nhom: 'dang_lam' | 'chua_so' | 'chua_bang'
  /** Đang ở đâu: công đoạn đầu tiên còn thiếu và thiếu bao nhiêu. */
  text: string
  /** Chỗ số ghi phải soát lại; rỗng = không có. */
  soat: string[]
}

export const TEN_NHOM: Record<TdlTinhTrang['nhom'], string> = {
  dang_lam: 'Đang làm',
  chua_so: 'Chưa có sổ',
  chua_bang: 'Chưa có bảng chi tiết',
}

const fmt = (n: number) => n.toLocaleString('vi-VN')

/** Phần trăm một công đoạn, làm tròn XUỐNG; null = chưa có số để tính. */
export function phanTram(us: readonly SoGop[]): number | null {
  const can = us.reduce((x, u) => x + u.needed, 0)
  if (can <= 0 || us.every((u) => u.done <= 0)) return null
  return Math.floor((100 * us.reduce((x, u) => x + u.xong, 0)) / can)
}

/** `cot` = các công đoạn đang bày, theo thứ tự danh mục. */
export function tinhTrangMa(
  m: TdlMa,
  cot: readonly { code: string; label: string }[],
): TdlTinhTrang {
  if (m.co_bang === 0) return { nhom: 'chua_bang', text: 'Thiếu bảng chi tiết', soat: [] }
  const qua = cot
    .map((c) => ({ ...c, so: soGop(m.hang, c.code) }))
    .filter((c) => c.so.some((u) => u.needed > 0))
  const soat: string[] = []
  for (const c of qua)
    for (const u of c.so) if (u.du > 0) soat.push(`${c.label} dư ${fmt(u.du)} ${u.unit}`)
  for (let i = 1; i < qua.length; i++) {
    const hon = sauHonTruoc(m.hang, qua[i - 1].code, qua[i].code)
    if (hon > 0) soat.push(`${qua[i].label} hơn ${qua[i - 1].label} ${fmt(hon)}`)
  }
  if (m.co_bang < m.so_dong) soat.push(`${m.so_dong - m.co_bang} đợt chưa có bảng`)

  if (!qua.some((c) => c.so.some((u) => u.done > 0)))
    return { nhom: 'chua_so', text: 'Chưa có sổ', soat }
  for (const c of qua) {
    const thieu = c.so.filter((u) => u.xong < u.needed)
    if (thieu.length)
      return {
        nhom: 'dang_lam',
        text: `${c.label} còn ${thieu.map((u) => `${fmt(Math.round((u.needed - u.xong) * 100) / 100)} ${u.unit}`).join(', ')}`,
        soat,
      }
  }
  return { nhom: 'dang_lam', text: `Xong tới ${qua[qua.length - 1].label}`, soat }
}

/** Dòng gửi xuống màn: số gộp theo công đoạn thay cho từng cụm / chi tiết. */
export type TdlDongMa = Omit<TdlMa, 'hang'> & {
  cd: Record<string, SoGop[]>
  tt: TdlTinhTrang
}

/** Chia ba nhóm; trong nhóm "Đang làm" mã phải soát lên đầu, còn lại giữ thứ tự lệnh. */
export function chiaNhomMa(ds: TdlDongMa[]): { ten: string; ma: TdlDongMa[] }[] {
  return (['dang_lam', 'chua_so', 'chua_bang'] as const)
    .map((n) => ({
      ten: TEN_NHOM[n],
      ma: ds
        .filter((m) => m.tt.nhom === n)
        .sort((a, b) => Number(b.tt.soat.length > 0) - Number(a.tt.soat.length > 0)),
    }))
    .filter((x) => x.ma.length > 0)
}

export type TdlDon = {
  id: string
  code: string
  ncc: string
  status: string
  hen: string | null
  /** Số ngày tới hẹn; âm = đã quá; null = chưa hẹn. */
  con: number | null
  /** Mã các lệnh khác cùng mua trong đơn này. */
  chung: string[]
}

/** Đỏ khi NCC trễ (đơn đã gửi); vàng khi qua hẹn mà đơn chưa gửi. */
export function mucDon(d: Pick<TdlDon, 'status' | 'con'>): 'tre' | 'qua_hen' | null {
  if (d.con == null || d.con >= 0) return null
  return daGuiNcc(d.status) ? 'tre' : 'qua_hen'
}

/** Ba nhóm đơn mua; số ở nhóm đầu đúng bằng "N đơn mua trễ" trên đầu trang. */
export function chiaNhomDon(ds: TdlDon[]): { ten: string; don: TdlDon[] }[] {
  return [
    { ten: 'Nhà cung cấp trễ hẹn', don: ds.filter((d) => mucDon(d) === 'tre') },
    { ten: 'Quá hẹn mà chưa gửi đơn', don: ds.filter((d) => mucDon(d) === 'qua_hen') },
    { ten: 'Chưa tới hẹn', don: ds.filter((d) => mucDon(d) === null) },
  ].filter((n) => n.don.length > 0)
}

export function xepDon(ds: Omit<TdlDon, 'con'>[], today: string): TdlDon[] {
  return ds
    .map((d) => ({ ...d, con: d.hen ? soNgay(today, d.hen) : null }))
    .sort(
      (a, b) => (a.con ?? Infinity) - (b.con ?? Infinity) || a.code.localeCompare(b.code),
    )
}

export type TdlGiaCong = {
  noi: string
  cong_doan: string
  don_vi: 'cụm' | 'bộ'
  giao: number
  dat: number
  o_diem: number
  cuoi: string | null
  /** Câu phải soát; null = bình thường. */
  soat: string | null
}

/** Gộp phương án theo nơi làm × khoảng công đoạn × đơn vị (không cộng cụm với bộ). */
export function gopGiaCong(
  plans: {
    noi: string
    cong_doan: string
    cluster_name: string | null
    so: SoPhuongAn
  }[],
  today: string,
): TdlGiaCong[] {
  const m = new Map<string, TdlGiaCong & { lech: number; lau: number }>()
  for (const p of plans) {
    const don_vi = p.cluster_name ? 'cụm' : 'bộ'
    const k = `${p.noi}|${p.cong_doan}|${don_vi}`
    let g = m.get(k)
    if (!g) {
      g = { noi: p.noi, cong_doan: p.cong_doan, don_vi, giao: 0, dat: 0, o_diem: 0, cuoi: null, soat: null, lech: 0, lau: 0 } // prettier-ignore
      m.set(k, g)
    }
    g.giao += p.so.giao
    g.dat += p.so.dat
    // Khoản âm (nhận vượt giao) là chỗ phải soát, không được trừ vào hàng thật còn ở điểm.
    if (p.so.o_diem > 0) g.o_diem += p.so.o_diem
    else g.lech -= p.so.o_diem
    g.lau = Math.max(g.lau, ngayODiem(p.so, today) ?? 0)
    for (const n of [p.so.lan_nhan_cuoi, p.so.lan_giao_cuoi])
      if (n && (!g.cuoi || n > g.cuoi)) g.cuoi = n
  }
  return [...m.values()]
    .map(({ lech, lau, ...g }) => ({
      ...g,
      soat:
        lech > 0
          ? `Nhận nhiều hơn giao ${lech.toLocaleString('vi-VN')}`
          : lau > NGAY_LAU
            ? `${lau} ngày chưa nhận về`
            : null,
    }))
    .sort((a, b) => b.o_diem - a.o_diem || b.dat - a.dat || a.noi.localeCompare(b.noi))
}
