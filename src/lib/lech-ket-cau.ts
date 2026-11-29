/**
 * LỆCH KẾT CẤU — bảng chi tiết xưởng dùng trên lệnh khác định mức hồ sơ SP
 * của Kỹ thuật ở đâu (27/11/2026, chủ dự án: "team kỹ thuật chưa chuẩn mực về
 * kết cấu … liệu dữ liệu có thể lội ngược dòng không").
 *
 * Đo 27/11: lệnh chưa ghi sổ khớp hồ sơ gần hết, lệnh đã ghi sổ lệch gần hết —
 * xưởng TÁCH dòng Kỹ thuật gộp ("Chân trước + chân sau"), chia cụm thật khi hồ
 * sơ không có cụm hoặc lấy cả SP làm một cụm. Định mức KHÔNG bao giờ bị ghi đè
 * từ lệnh (saveAsBom bỏ ở 0096) — hàm này chỉ KỂ chỗ lệch để Kỹ thuật tự sửa.
 *
 * Chỉ so chi tiết xưởng làm: nhóm hàng mua / ngoài khung (ngũ kim, bao bì, nệm,
 * gỗ…) không vào sổ nên lệnh hay bỏ bớt — so chúng chỉ ra nhiễu. Quy cách lệnh
 * bỏ trống cũng không tính là lệch (thống kê không gõ lại, không phải đổi).
 */
import { isPurchasedGroup } from './stage-route'

export type DongLenh = {
  cluster: string | null
  name: string
  qty_per_unit: number
  group_code: string | null
  spec_thickness_mm: number | null
  spec_width_mm: number | null
  spec_length_mm: number | null
}

export type DongHoSo = {
  cluster: string | null
  part_name: string
  qty: number | null
  group_code: string | null
  dim_a_mm: number | null
  dim_b_mm: number | null
  cut_length_mm: number | null
}

export type LechSP = {
  /** Lệnh có, hồ sơ không (thường là xưởng tách một dòng gộp). */
  them: { ten: string; cum: string | null; sl: number }[]
  /** Hồ sơ có, lệnh không. */
  thieu: { ten: string; cum: string | null }[]
  doiCum: { ten: string; tu: string | null; sang: string | null }[]
  /** Cụm trên lệnh mà hồ sơ không có cụm nào cùng tên. */
  cumMoi: string[]
  khacSL: { ten: string; hoSo: number | null; lenh: number }[]
  khacQC: { ten: string; hoSo: string; lenh: string }[]
}

const chuan = (s: string | null | undefined) =>
  (s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()

const xuongLam = (g: string | null) => !isPurchasedGroup(g)

const bang = (a: number | null, b: number | null) =>
  a == null || b == null ? a == null && b == null : Math.abs(Number(a) - Number(b)) < 1e-6

const qc = (v: (number | null)[]) => v.map((x) => (x == null ? '·' : String(x))).join('×')

/**
 * So một dòng SP. `cumHoSo` = tên mọi cụm của hồ sơ (kể cả cụm chưa có chi tiết)
 * để không gọi nhầm cụm có sẵn là "cụm mới".
 */
export function lechKetCau(
  lenh: DongLenh[],
  hoSo: DongHoSo[],
  cumHoSo: string[],
): LechSP {
  const out: LechSP = {
    them: [],
    thieu: [],
    doiCum: [],
    cumMoi: [],
    khacSL: [],
    khacQC: [],
  }
  const kho = hoSo
    .filter((p) => xuongLam(p.group_code))
    .map((p) => ({ p, ten: chuan(p.part_name), cum: chuan(p.cluster), dung: false }))

  for (const c of lenh.filter((x) => xuongLam(x.group_code))) {
    const ten = chuan(c.name)
    const cum = chuan(c.cluster)
    // Cùng tên + cùng cụm trước, rồi mới cùng tên (= chi tiết bị đổi cụm).
    let m = kho.find((x) => !x.dung && x.ten === ten && x.cum === cum)
    const doiCum = !m
    if (!m) m = kho.find((x) => !x.dung && x.ten === ten)
    if (!m) {
      out.them.push({ ten: c.name, cum: c.cluster, sl: c.qty_per_unit })
      continue
    }
    m.dung = true
    if (doiCum) out.doiCum.push({ ten: c.name, tu: m.p.cluster, sang: c.cluster })
    if (!bang(c.qty_per_unit, m.p.qty))
      out.khacSL.push({ ten: c.name, hoSo: m.p.qty, lenh: c.qty_per_unit })
    const l = [c.spec_thickness_mm, c.spec_width_mm, c.spec_length_mm]
    const h = [m.p.dim_a_mm, m.p.dim_b_mm, m.p.cut_length_mm]
    // Ô lệnh bỏ trống không phải lệch — chỉ so ô thống kê có gõ.
    if (l.some((v, i) => v != null && !bang(v, h[i])))
      out.khacQC.push({ ten: c.name, hoSo: qc(h), lenh: qc(l) })
  }
  for (const x of kho)
    if (!x.dung) out.thieu.push({ ten: x.p.part_name, cum: x.p.cluster })

  const coSan = new Set(cumHoSo.map(chuan))
  const daBao = new Set<string>()
  for (const c of lenh) {
    const k = chuan(c.cluster)
    if (!k || coSan.has(k) || daBao.has(k)) continue
    daBao.add(k)
    out.cumMoi.push(c.cluster!.trim())
  }
  return out
}

export function coLech(l: LechSP): boolean {
  return (
    l.them.length +
      l.thieu.length +
      l.doiCum.length +
      l.cumMoi.length +
      l.khacSL.length +
      l.khacQC.length >
    0
  )
}

/** Gộp lệch của nhiều dòng cùng một SP (một SP lặp ở nhiều đợt của lệnh). */
export function gopLech(ds: LechSP[]): LechSP {
  const gop = <T>(xs: T[]) => {
    const seen = new Set<string>()
    return xs.filter((x) => {
      const k = JSON.stringify(x)
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }
  return {
    them: gop(ds.flatMap((d) => d.them)),
    thieu: gop(ds.flatMap((d) => d.thieu)),
    doiCum: gop(ds.flatMap((d) => d.doiCum)),
    cumMoi: gop(ds.flatMap((d) => d.cumMoi)),
    khacSL: gop(ds.flatMap((d) => d.khacSL)),
    khacQC: gop(ds.flatMap((d) => d.khacQC)),
  }
}

export type LechTheoSP =
  | { ma: string; ten: string; chuaDinhMuc: false; lech: LechSP }
  /** Hồ sơ chưa có định mức — thống kê tự khai `soDong` chi tiết trên lệnh. */
  | { ma: string; ten: string; chuaDinhMuc: true; soDong: number }

const cumTxt = (c: string | null) => (c ? c.trim() : 'không cụm')

/**
 * Nội dung việc giao Kỹ thuật. Trần 5.000 ký tự (cột mô tả việc): quá thì cắt ở
 * ranh một SP và nói còn bao nhiêu SP — người đọc mở Bảng chi tiết để xem tiếp.
 */
export function moTaLech(
  lenh: { code: string; id: string },
  ds: LechTheoSP[],
  ngay: string,
  nguoi: string,
  tran = 5000,
): string {
  const dau = [
    `Lệnh ${lenh.code}: bảng chi tiết xưởng đang dùng khác định mức hồ sơ SP ở ${ds.length} mã.`,
    'Thống kê đã sửa trên lệnh theo thực tế làm. Nhờ Kỹ thuật xem và chuẩn hoá hồ sơ SP để lệnh sau nạp đúng.',
    `Cập nhật ${ngay} · lần lưu của ${nguoi}.`,
  ].join('\n')
  const cuoi = [
    'Chỉ so chi tiết xưởng làm; ngũ kim, bao bì, nệm, gỗ… không so. Ô quy cách lệnh để trống không tính là lệch.',
    `Bảng chi tiết của lệnh: /thongke/lsx/${lenh.id}/dinh-hinh`,
  ].join('\n')

  const khoi = ds.map((sp) => {
    const r = [`■ ${sp.ma} · ${sp.ten}`]
    if (sp.chuaDinhMuc) {
      r.push(
        `  Hồ sơ CHƯA có định mức — thống kê đã tự khai ${sp.soDong} chi tiết trên lệnh. Nhờ lập định mức.`,
      )
      return r.join('\n')
    }
    const l = sp.lech
    if (l.them.length)
      r.push(
        `  Lệnh có, hồ sơ không: ${l.them.map((x) => `${x.ten} (${cumTxt(x.cum)}) ×${x.sl}`).join('; ')}`,
      )
    if (l.thieu.length)
      r.push(
        `  Hồ sơ có, lệnh không: ${l.thieu.map((x) => `${x.ten} (${cumTxt(x.cum)})`).join('; ')}`,
      )
    if (l.doiCum.length)
      r.push(
        `  Đổi cụm: ${l.doiCum.map((x) => `${x.ten}: ${cumTxt(x.tu)} → ${cumTxt(x.sang)}`).join('; ')}`,
      )
    if (l.cumMoi.length) r.push(`  Cụm mới, hồ sơ chưa có: ${l.cumMoi.join(', ')}`)
    if (l.khacSL.length)
      r.push(
        `  Khác số CT/SP: ${l.khacSL.map((x) => `${x.ten}: hồ sơ ${x.hoSo ?? '·'} → lệnh ${x.lenh}`).join('; ')}`,
      )
    if (l.khacQC.length)
      r.push(
        `  Khác quy cách: ${l.khacQC.map((x) => `${x.ten}: hồ sơ ${x.hoSo} → lệnh ${x.lenh}`).join('; ')}`,
      )
    return r.join('\n')
  })

  let than = ''
  let i = 0
  for (; i < khoi.length; i++) {
    const thu = than + '\n\n' + khoi[i]
    const conLai = `\n\n… và ${khoi.length - i - 1} mã nữa — xem Bảng chi tiết của lệnh.`
    if ((dau + thu + '\n\n' + cuoi + conLai).length > tran) break
    than = thu
  }
  if (i < khoi.length)
    than += `\n\n… và ${khoi.length - i} mã nữa — xem Bảng chi tiết của lệnh.`
  return `${dau}${than}\n\n${cuoi}`
}
