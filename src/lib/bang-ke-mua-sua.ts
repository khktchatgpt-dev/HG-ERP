import { docSo, hienSo } from './so-o-luoi'
import {
  soVtl,
  tron6,
  type VtlDong,
  type VtlDongXem,
  type VtlMaDong,
} from './vat-tu-theo-lenh'

/**
 * RÀ BẢNG KÊ MUA — luật thuần của phần SỬA trên màn "Vật tư theo lệnh" (bản vẽ 4,
 * duyệt 23/12/2026: https://claude.ai/artifact/YCSJMgNZsrT3TeKCmXfFbg).
 *
 * Bước 1: gắn / bỏ mã vật tư cho một dòng bảng kê và đánh dấu đã rà.
 * Bước 2: sửa tên, quy cách, định mức, đơn vị, quy đổi, "Không so", ghi chú.
 * Bước 3: thêm một dòng vào bảng kê của sản phẩm, xoá một dòng (hỏi lại một câu).
 * Màn và máy chủ dùng CHUNG các hàm ở đây: ô lọc "Rà" đếm và lọc bằng một vị từ; câu
 * "đổi gì" trên thanh của ngăn sửa và dòng ghi vào nhật ký (0330) do một hàm dựng
 * (`soanDoiMa`, `soanDoiTruong`).
 */

// ── ô lọc "Rà" của tờ sản phẩm ───────────────────────────────────────────────

export const RA_LOC = ['chua_ra', 'can_hoi', 'chua_ma', 'trong_dm', 'da_ra'] as const
export type RaLoc = (typeof RA_LOC)[number]

export const RA_LOC_LABEL: Record<RaLoc, string> = {
  chua_ra: 'Chưa rà',
  can_hoi: 'Cần hỏi',
  chua_ma: 'Chưa có mã',
  trong_dm: 'Trống định mức',
  da_ra: 'Đã rà',
}

export const raLocHopLe = (s: string | undefined | null): RaLoc | null =>
  (RA_LOC as readonly string[]).includes(s ?? '') ? (s as RaLoc) : null

type DongRa = Pick<VtlDong, 'daRa' | 'coHoi' | 'dm'> & {
  ma: Pick<VtlMaDong, 'goiY'>[]
}

/** Dòng có thuộc ô lọc không — MỘT vị từ cho số trên ô chọn và cho phép lọc. */
export function thuocRa(d: DongRa, k: RaLoc): boolean {
  switch (k) {
    case 'chua_ra':
      return !d.daRa
    case 'da_ra':
      return d.daRa
    // Câu hỏi chỉ còn là việc khi dòng chưa ai rà.
    case 'can_hoi':
      return d.coHoi && !d.daRa
    // Mã máy gợi ý chưa ai chọn thì chưa tính là có mã.
    case 'chua_ma':
      return !d.ma.some((m) => !m.goiY)
    case 'trong_dm':
      return d.dm == null
  }
}

export function demRa(ds: DongRa[]): Record<RaLoc, number> {
  const out = { chua_ra: 0, can_hoi: 0, chua_ma: 0, trong_dm: 0, da_ra: 0 }
  for (const d of ds) for (const k of RA_LOC) if (thuocRa(d, k)) out[k] += 1
  return out
}

/**
 * Dòng CHƯA RÀ kế tiếp sau dòng đang đứng, theo thứ tự đang bày (hết thì vòng lại
 * đầu) — cho nút "Đã rà, sang dòng kế". Không còn dòng nào chưa rà thì null.
 */
export function dongRaKe(
  ds: { id: string; daRa: boolean }[],
  dang: string,
): string | null {
  const i = ds.findIndex((d) => d.id === dang)
  const xep = i < 0 ? ds : [...ds.slice(i + 1), ...ds.slice(0, i)]
  return xep.find((d) => !d.daRa && d.id !== dang)?.id ?? null
}

// ── đổi mã ───────────────────────────────────────────────────────────────────

export type MaTruoc = Pick<VtlMaDong, 'id' | 'code' | 'goiY'>

/**
 * Từ lượt sửa (thêm / bỏ) và mã dòng ĐANG có, ra việc phải ghi và câu kể lại.
 *   gan = mã phải nối vào dòng như mã đã chọn (mã mới, hoặc mã gợi ý được chọn)
 *   go  = mã phải gỡ khỏi dòng
 * Mã đã chọn sẵn mà "thêm" lần nữa, mã không có mà "bỏ" thì không thành việc — nên
 * áp cùng một lượt sửa sang dòng của sản phẩm khác vẫn ra đúng việc của dòng đó.
 */
export function soanDoiMa(input: {
  truoc: MaTruoc[]
  them: { id: string; code: string }[]
  bo: string[]
}): { gan: string[]; go: string[]; chu: string[] } {
  const co = new Map(input.truoc.map((m) => [m.id, m]))
  const gan: string[] = []
  const go: string[] = []
  const chu: string[] = []
  for (const m of input.them) {
    const cu = co.get(m.id)
    if ((cu && !cu.goiY) || gan.includes(m.id)) continue
    gan.push(m.id)
    chu.push(cu ? `Chọn mã gợi ý ${cu.code}` : `Gắn mã ${m.code}`)
  }
  for (const id of input.bo) {
    const cu = co.get(id)
    if (!cu || gan.includes(id) || go.includes(id)) continue
    go.push(id)
    chu.push(cu.goiY ? `Bỏ mã gợi ý ${cu.code}` : `Bỏ mã ${cu.code}`)
  }
  return { gan, go, chu }
}

/** Câu kể việc đổi dấu "đã rà"; null = không đổi. */
export const chuRa = (truoc: boolean, sau: boolean | null): string | null =>
  sau == null || sau === truoc ? null : sau ? 'Đã rà' : 'Bỏ đã rà'

// ── ô tra mã ─────────────────────────────────────────────────────────────────

/** Một mã trả về từ ô tra (máy chủ tìm trong danh mục vật tư). */
export type TraMaKq = { id: string; code: string; ten: string; dvt: string; ton: number }

/**
 * Xếp kết quả tra: mã máy gợi ý cho dòng đứng đầu, rồi mã ĐÃ ĐẶT cho lệnh (người mua
 * đã dùng chính mã đó để đặt), rồi phần còn lại — trong mỗi bậc giữ thứ tự khớp chữ
 * của máy chủ.
 */
export function xepTraMa<T extends { id: string }>(
  kq: T[],
  goiY: ReadonlySet<string>,
  dat: Record<string, number>,
): T[] {
  const bac = (x: T) => (goiY.has(x.id) ? 0 : (dat[x.id] ?? 0) > 0 ? 1 : 2)
  return kq
    .map((x, i) => ({ x, i }))
    .sort((a, b) => bac(a.x) - bac(b.x) || a.i - b.i)
    .map((o) => o.x)
}

// ── quy đổi đơn vị ───────────────────────────────────────────────────────────

const dv = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()

/** Tên đơn vị mua để nói trong câu quy đổi: "Bì (104 sợi)" → "Bì". */
export const tenDvtMua = (s: string | null | undefined): string =>
  (s ?? '').trim().split(/[ (]/)[0] || 'đơn vị mua'

/**
 * Câu quy đổi của một dòng, để người rà THẤY máy đang so thế nào:
 *   · dòng có quy đổi (104 sợi / bì)  → "1 Bì = 104 cái"
 *   · chưa có quy đổi mà mã đã chọn tính theo đơn vị khác đơn vị dòng → "1 Con = 1 cái"
 *     (máy đang so một đổi một).
 * Cùng đơn vị thì không có gì để nói.
 */
export function cauQuyDoi(
  d: Pick<VtlDong, 'dvt' | 'quyDoi' | 'dvtMua' | 'ma'>,
  ma: Pick<VtlMaDong, 'dvt' | 'goiY'>[] = d.ma,
): string[] {
  const dong = d.dvt || '?'
  if (d.quyDoi != null) {
    return [`1 ${tenDvtMua(d.dvtMua)} = ${soVtl(d.quyDoi, 4)} ${dong}`]
  }
  const khac = new Map<string, string>()
  for (const m of ma) {
    if (m.goiY || !m.dvt || dv(m.dvt) === dv(d.dvt)) continue
    if (!khac.has(dv(m.dvt))) khac.set(dv(m.dvt), m.dvt.trim())
  }
  return [...khac.values()].map((u) => `1 ${u} = 1 ${dong}`)
}

// ── mã của bản nháp ──────────────────────────────────────────────────────────

/** Một mã trong danh sách của ngăn sửa: mã đã lưu của dòng, hoặc mã vừa gắn trong nháp. */
export type MaNhap = VtlMaDong & { moi: boolean }

/**
 * Danh sách mã của dòng THEO BẢN NHÁP: bỏ mã vừa gỡ, mã gợi ý vừa chọn thành mã đã
 * chọn, thêm mã vừa tra. Ô quy đổi và danh sách trên màn đọc cùng danh sách này.
 */
export function maCuaNhap(
  ma: VtlMaDong[],
  them: TraMaKq[],
  bo: readonly string[],
  dat: Record<string, number>,
): MaNhap[] {
  const vuaGan = new Set(them.map((x) => x.id))
  const daLuu = new Set(ma.map((m) => m.id))
  return [
    ...ma
      .filter((m) => !bo.includes(m.id))
      .map((m) => ({ ...m, goiY: m.goiY && !vuaGan.has(m.id), moi: false })),
    ...them
      .filter((x) => !daLuu.has(x.id))
      .map((x) => ({
        id: x.id,
        code: x.code,
        ten: x.ten,
        dvt: x.dvt,
        spec: null,
        goiY: false,
        ton: x.ton,
        dat: dat[x.id] ?? 0,
        moi: true,
      })),
  ]
}

// ── sửa các trường của dòng (bước 2) ─────────────────────────────────────────

/** Lý do "Không so cần – đặt" để chọn. Lý do cũ không nằm trong danh sách vẫn giữ. */
export const LY_DO_KHONG_SO = [
  'Mua theo tấm, cây rồi cắt',
  'Mua theo cuộn, kiện rồi dùng dần',
  'Dùng chung nhiều lệnh',
  'Kho có sẵn, không đặt theo lệnh',
] as const

/** Quy đổi của dòng: MỘT đơn vị mua = `so` đơn vị bảng kê. */
export type QuyDoiDong = { so: number; dvtMua: string }

/** Các trường sửa được của MỘT dòng bảng kê. */
export type TruongDong = {
  ten: string
  quyCach: string | null
  dvt: string
  dm: number | null
  quyDoi: QuyDoiDong | null
  /** Lý do không so cần – đặt; null = có so. */
  khongSo: string | null
  ghiChu: string | null
}
export type TruongKey = keyof TruongDong

/**
 * Trường thuộc về VẬT TƯ chứ không riêng sản phẩm: số cả lệnh cộng mọi dòng của vật
 * tư, nên đơn vị, quy đổi, không so phải giống nhau giữa các dòng đó. Ô tick "… cho cả
 * n sản phẩm" áp các trường này (cùng với mã) sang dòng của sản phẩm khác; định mức,
 * tên, quy cách, ghi chú luôn sửa riêng từng sản phẩm (Q2).
 */
export const TRUONG_CHUNG: readonly TruongKey[] = ['dvt', 'quyDoi', 'khongSo']

export const truongCua = (
  d: Pick<
    VtlDong,
    'ten' | 'quyCach' | 'dvt' | 'dm' | 'quyDoi' | 'dvtMua' | 'khongSo' | 'ghiChu'
  >,
): TruongDong => ({
  ten: d.ten,
  quyCach: d.quyCach,
  dvt: d.dvt,
  dm: d.dm,
  quyDoi: d.quyDoi != null ? { so: d.quyDoi, dvtMua: d.dvtMua ?? '' } : null,
  khongSo: d.khongSo,
  ghiChu: d.ghiChu,
})

const g = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
const bangSo = (a: number | null, b: number | null) =>
  a == null || b == null ? a === b : Math.abs(a - b) < 1e-9
const bangQd = (a: QuyDoiDong | null, b: QuyDoiDong | null) =>
  a == null || b == null
    ? a === b
    : bangSo(a.so, b.so) && tenDvtMua(a.dvtMua) === tenDvtMua(b.dvtMua)

/** "1 Bì = 104 cái" — câu quy đổi trên thanh của ngăn và trong nhật ký. */
export const chuQuyDoi = (q: QuyDoiDong, dvt: string): string =>
  `1 ${tenDvtMua(q.dvtMua)} = ${soVtl(q.so, 6)} ${dvt || '?'}`

const chuDm = (x: number | null) => (x == null ? 'chưa có' : soVtl(x, 6))

/**
 * So các trường muốn ghi (`sau`) với bản đang lưu (`truoc`): ra phần THẬT SỰ đổi và
 * câu kể lại từng thay đổi. Màn dùng để bày "đổi gì" và gửi đi; máy chủ dùng để ghi và
 * viết nhật ký. `chi` giới hạn trường được xét — dòng của sản phẩm khác chỉ nhận
 * `TRUONG_CHUNG`. Chữ chỉ khác khoảng trắng thì không tính là đổi.
 */
export function soanDoiTruong(
  truoc: TruongDong,
  sau: Partial<TruongDong>,
  chi?: readonly TruongKey[],
): { doi: Partial<TruongDong>; chu: string[] } {
  const co = (k: TruongKey) => sau[k] !== undefined && (!chi || chi.includes(k))
  const doi: Partial<TruongDong> = {}
  const chu: string[] = []
  if (co('ten') && g(sau.ten) && g(sau.ten) !== g(truoc.ten)) {
    doi.ten = g(sau.ten)
    chu.push(`Tên: ${g(truoc.ten)} → ${doi.ten}`)
  }
  if (co('quyCach') && g(sau.quyCach) !== g(truoc.quyCach)) {
    doi.quyCach = g(sau.quyCach) || null
    chu.push(`Quy cách: ${g(truoc.quyCach) || '—'} → ${doi.quyCach ?? '—'}`)
  }
  if (co('dm') && !bangSo(sau.dm ?? null, truoc.dm)) {
    doi.dm = sau.dm ?? null
    chu.push(`ĐM / SP ${chuDm(truoc.dm)} → ${chuDm(doi.dm)}`)
  }
  if (co('dvt') && g(sau.dvt) && g(sau.dvt) !== g(truoc.dvt)) {
    doi.dvt = g(sau.dvt)
    chu.push(`ĐVT ${g(truoc.dvt) || '—'} → ${doi.dvt}`)
  }
  if (co('quyDoi') && !bangQd(sau.quyDoi ?? null, truoc.quyDoi)) {
    const moi = sau.quyDoi ?? null
    doi.quyDoi = moi
    const dvtCu = g(truoc.dvt)
    const dvtMoi = doi.dvt ?? dvtCu
    chu.push(
      moi == null
        ? `Bỏ quy đổi ${chuQuyDoi(truoc.quyDoi!, dvtCu)}`
        : truoc.quyDoi == null
          ? `Quy đổi ${chuQuyDoi(moi, dvtMoi)}`
          : `Quy đổi ${chuQuyDoi(truoc.quyDoi, dvtCu)} → ${chuQuyDoi(moi, dvtMoi)}`,
    )
  }
  if (co('khongSo') && g(sau.khongSo) !== g(truoc.khongSo)) {
    const moi = g(sau.khongSo) || null
    doi.khongSo = moi
    chu.push(
      moi == null
        ? 'Bỏ không so'
        : truoc.khongSo == null
          ? `Không so: ${moi}`
          : `Lý do không so: ${g(truoc.khongSo)} → ${moi}`,
    )
  }
  if (co('ghiChu') && g(sau.ghiChu) !== g(truoc.ghiChu)) {
    const moi = g(sau.ghiChu) || null
    doi.ghiChu = moi
    chu.push(
      moi == null
        ? 'Xoá ghi chú'
        : truoc.ghiChu == null
          ? `Ghi chú: ${moi}`
          : `Ghi chú: ${g(truoc.ghiChu)} → ${moi}`,
    )
  }
  return { doi, chu }
}

/** Trường nào đổi thì số "cần" của vật tư đổi theo — có thì ngăn sửa bày bản xem trước. */
export const TRUONG_TINH: readonly TruongKey[] = ['dm', 'dvt', 'quyDoi', 'khongSo']

/** Áp các trường đổi lên đầu vào của bản xem trước (`xemTruocVtl`). */
export function apTruongXem(goc: VtlDongXem, t: Partial<TruongDong>): VtlDongXem {
  return {
    ...goc,
    ...(t.dm !== undefined ? { dm: t.dm } : {}),
    ...(t.dvt !== undefined ? { dvt: t.dvt } : {}),
    ...(t.quyDoi !== undefined
      ? { quyDoi: t.quyDoi?.so ?? null, dvtMua: t.quyDoi?.dvtMua ?? null }
      : {}),
    ...(t.khongSo !== undefined ? { khongSo: t.khongSo != null, lyDo: t.khongSo } : {}),
  }
}

/** Lấy riêng một nhóm trường từ lượt đổi (trường chung, trường làm đổi số cần). */
export function locTruong(
  doi: Partial<TruongDong>,
  chi: readonly TruongKey[],
): Partial<TruongDong> {
  return Object.fromEntries(
    Object.entries(doi).filter(
      ([k, v]) => v !== undefined && chi.includes(k as TruongKey),
    ),
  )
}

// ── ô nhập của ngăn sửa ──────────────────────────────────────────────────────

/** Chữ đang gõ trong các ô của ngăn sửa. */
export type ODong = {
  ten: string
  quyCach: string
  dm: string
  dvt: string
  ghiChu: string
  /** null = chưa đụng tới: ô bày số đang lưu, chưa có quy đổi thì bày 1. */
  quyDoi: string | null
  khongSo: boolean
  lyDo: string
}
export type OKey = 'ten' | 'quyCach' | 'dm' | 'dvt' | 'quyDoi' | 'lyDo' | 'ghiChu'

export const oTuTruong = (t: TruongDong): ODong => ({
  ten: t.ten,
  quyCach: t.quyCach ?? '',
  dm: hienSo(t.dm),
  dvt: t.dvt,
  ghiChu: t.ghiChu ?? '',
  quyDoi: null,
  khongSo: t.khongSo != null,
  lyDo: t.khongSo ?? '',
})

/** Chữ trong ô quy đổi: chữ đang gõ, chưa gõ thì số đang lưu, chưa có thì 1. */
export const chuOQuyDoi = (o: Pick<ODong, 'quyDoi'>, truoc: TruongDong): string =>
  o.quyDoi ?? hienSo(truoc.quyDoi?.so ?? 1)

/** Dòng "Quy đổi" của ngăn sửa: bày theo đơn vị nào, có mã khác đơn vị không. */
export type OQuyDoi = {
  /** Tên đơn vị mua đứng trước dấu bằng. */
  dvtMua: string
  /** Mã đã chọn tính theo đơn vị KHÁC đơn vị dòng — có thì ô không được để trống. */
  maKhac: { code: string; dvt: string } | null
}

/**
 * Có bày dòng "Quy đổi" không (Q3): dòng đã có quy đổi, hoặc có mã đã chọn tính theo
 * đơn vị khác đơn vị dòng (Con và cái, Bì và cái). Cùng đơn vị, chưa có quy đổi thì
 * không có gì để nói.
 */
export function oQuyDoi(
  truoc: Pick<TruongDong, 'quyDoi'>,
  ma: Pick<VtlMaDong, 'code' | 'dvt' | 'goiY'>[],
  dvtDong: string,
): OQuyDoi | null {
  const khac = ma.find((m) => !m.goiY && !!m.dvt && dv(m.dvt) !== dv(dvtDong))
  const maKhac = khac ? { code: khac.code, dvt: khac.dvt!.trim() } : null
  if (truoc.quyDoi)
    return { dvtMua: maKhac?.dvt ?? tenDvtMua(truoc.quyDoi.dvtMua), maKhac }
  return maKhac ? { dvtMua: maKhac.dvt, maKhac } : null
}

/**
 * Lý do chưa lưu được, gắn với ô phải sửa — câu bấm được nhảy tới đúng ô đó. `nhe` =
 * còn THIẾU chứ chưa sai (ngăn Thêm vật tư vừa mở): bày vàng, không bày đỏ.
 */
export type ChanO = { o: OKey; chu: string; nhe?: true }

const SO_TOI_DA = 999_999_999

/**
 * Đọc các ô đang gõ thành trường muốn ghi + danh sách chỗ còn vướng. Trường nào vướng
 * thì `sau` giữ giá trị đang lưu (không báo "đổi" một thứ chưa đọc được).
 *   · ĐM / SP: trống = chưa có; số kiểu Việt (`docSo`), từ 0 trở lên.
 *   · Quy đổi: số lớn hơn 0. Dòng CHƯA có quy đổi mà ô vẫn là 1 thì không ghi gì —
 *     máy vốn so một đổi một. Ô trống: có mã khác đơn vị thì chặn (Q3), không thì là
 *     bỏ quy đổi.
 *   · Không so: đã tick thì phải có lý do.
 */
export function docODong(
  o: ODong,
  truoc: TruongDong,
  qd: OQuyDoi | null,
): { sau: TruongDong; chan: ChanO[] } {
  const chan: ChanO[] = []
  const sau: TruongDong = { ...truoc }
  const ten = g(o.ten)
  const dvt = g(o.dvt)
  const thieu: [OKey, string][] = []
  if (ten) sau.ten = ten
  else thieu.push(['ten', 'tên vật tư'])
  if (dvt) sau.dvt = dvt
  else thieu.push(['dvt', 'ĐVT'])
  if (thieu.length > 0)
    chan.push({
      o: thieu[0][0],
      chu: `Còn thiếu: ${thieu.map((x) => x[1]).join(', ')}.`,
      nhe: true,
    })
  sau.quyCach = g(o.quyCach) || null
  sau.ghiChu = g(o.ghiChu) || null

  const dmChu = o.dm.trim()
  if (!dmChu) sau.dm = null
  else {
    const n = docSo(dmChu)
    if (n == null) chan.push({ o: 'dm', chu: `ĐM / SP “${dmChu}” không phải số.` })
    else if (n < 0) chan.push({ o: 'dm', chu: 'ĐM / SP không được nhỏ hơn 0.' })
    else if (n > SO_TOI_DA) chan.push({ o: 'dm', chu: `ĐM / SP “${dmChu}” lớn quá.` })
    else sau.dm = tron6(n)
  }

  if (qd) {
    const chu = chuOQuyDoi(o, truoc).trim()
    if (!chu) {
      if (qd.maKhac)
        chan.push({
          o: 'quyDoi',
          chu: `Mã ${qd.maKhac.code} tính theo ${qd.maKhac.dvt}, dòng tính theo ${dvt || '?'}: nhập số ${dvt || '?'} trong một ${qd.maKhac.dvt}.`,
        })
      else sau.quyDoi = null
    } else {
      const n = docSo(chu)
      if (n == null || n <= 0 || n > SO_TOI_DA)
        chan.push({ o: 'quyDoi', chu: `Quy đổi “${chu}” phải là số lớn hơn 0.` })
      else if (truoc.quyDoi)
        sau.quyDoi = bangSo(n, truoc.quyDoi.so)
          ? truoc.quyDoi
          : { so: tron6(n), dvtMua: qd.dvtMua }
      else sau.quyDoi = bangSo(n, 1) ? null : { so: tron6(n), dvtMua: qd.dvtMua }
    }
  }

  if (!o.khongSo) sau.khongSo = null
  else if (g(o.lyDo)) sau.khongSo = g(o.lyDo)
  else chan.push({ o: 'lyDo', chu: 'Đã tick “Không so”: chọn lý do.' })
  return { sau, chan }
}

/**
 * Dòng "không so" CHỈ VÌ bảng kê không ghi số lượng: vừa gõ định mức thì lý do đó hết
 * đúng — màn bỏ tick giúp (người rà tick lại được).
 */
export const khongSoViTrongSo = (t: TruongDong): boolean =>
  t.dm == null && t.khongSo != null && /không ghi số/i.test(t.khongSo)

/**
 * Vật tư dùng chung mà đổi ĐVT riêng một dòng: số cả lệnh sẽ cộng lẫn hai đơn vị.
 * `dvtKhac` = đơn vị của các dòng còn lại của vật tư.
 */
export function chanDvtRieng(
  dvtMoi: string | undefined,
  dvtKhac: string[],
): ChanO | null {
  if (dvtMoi == null) return null
  const lech = [...new Set(dvtKhac.map(g).filter((u) => dv(u) !== dv(dvtMoi)))]
  if (lech.length === 0) return null
  const cu = lech.map((u) => `“${u}”`).join(', ')
  return {
    o: 'dvt',
    chu: `ĐVT “${g(dvtMoi)}” khác các dòng còn lại của vật tư này (${cu}): tích ô áp cho cả vật tư, hoặc giữ ${cu}.`,
  }
}

/**
 * Chữ của ô tick "… cả n sản phẩm dùng vật tư này": nói ĐÚNG những gì lượt lưu sẽ áp
 * sang dòng của sản phẩm khác. Chưa đổi gì thì nói việc hay gặp nhất: gắn mã.
 */
export function cauApChung(x: {
  gan: number
  go: number
  /** Phần `TRUONG_CHUNG` của lượt đổi. */
  truong: Partial<TruongDong>
}): string {
  const viec: string[] = []
  if (x.gan > 0 && x.go > 0) viec.push('gắn và bỏ mã')
  else if (x.go > 0) viec.push('bỏ mã')
  else if (x.gan > 0) viec.push('gắn mã')
  if (x.truong.dvt !== undefined) viec.push('đổi ĐVT')
  if (x.truong.quyDoi !== undefined)
    viec.push(x.truong.quyDoi == null ? 'bỏ quy đổi' : 'ghi quy đổi')
  if (x.truong.khongSo !== undefined)
    viec.push(x.truong.khongSo == null ? 'bỏ “Không so”' : 'ghi “Không so”')
  if (viec.length === 0) viec.push('gắn mã')
  const chiBoMa = viec.length === 1 && x.go > 0
  const chu = viec.join(', ')
  return `${chu[0].toUpperCase()}${chu.slice(1)} ${chiBoMa ? 'ở' : 'cho'}`
}

// ── thêm vật tư, xoá dòng (bước 3) ───────────────────────────────────────────

/** Dòng trống: "bản đang lưu" của ngăn Thêm vật tư — ô nào gõ vào cũng là mới. */
export const TRUONG_RONG: TruongDong = {
  ten: '',
  quyCach: null,
  dvt: '',
  dm: null,
  quyDoi: null,
  khongSo: null,
  ghiChu: null,
}

/** Các ô của ngăn Thêm vật tư lúc vừa mở. */
export const oRong = (): ODong => oTuTruong(TRUONG_RONG)

/** Ngăn Thêm đã có chữ nào chưa — có thì rời đi phải hỏi, không âm thầm bỏ. */
export const oCoChu = (o: ODong): boolean =>
  o.khongSo || [o.ten, o.quyCach, o.dm, o.dvt, o.ghiChu].some((s) => s.trim() !== '')

const khoaChu = (s: string | null | undefined) => g(s).toLowerCase()

/**
 * Dòng đã có của sản phẩm TRÙNG với dòng sắp thêm: cùng tên VÀ cùng quy cách (không kể
 * hoa thường, khoảng trắng) — thêm nữa là số cần bị tính hai lần. Cùng tên khác quy
 * cách là hai dòng thật ("Nẹp V carton" 580 và 720*50*50) nên không chặn.
 */
export function dongTrung<T extends { ten: string; quyCach: string | null }>(
  ds: T[],
  ten: string,
  quyCach: string | null,
): T | null {
  const t = khoaChu(ten)
  if (!t) return null
  const q = khoaChu(quyCach)
  return ds.find((d) => khoaChu(d.ten) === t && khoaChu(d.quyCach) === q) ?? null
}

/** Câu chặn khi dòng sắp thêm trùng một dòng đã có — nói luôn cách gỡ. */
export const chanTrung = (d: { ten: string; quyCach: string | null }): ChanO => ({
  o: 'ten',
  chu: `Sản phẩm đã có dòng “${g(d.ten)}”${
    d.quyCach ? ` quy cách ${g(d.quyCach)}` : ''
  }: sửa dòng đó, không thêm dòng mới.`,
})

/** Một dòng kể thành chữ — nhật ký của lượt thêm và lượt xoá dùng chung. */
function keDong(t: TruongDong, ma: string[]): string[] {
  const dvt = g(t.dvt) || '?'
  return [
    ...(t.quyCach ? [`Quy cách ${g(t.quyCach)}`] : []),
    t.dm == null ? `Chưa có định mức, ĐVT ${dvt}` : `ĐM / SP ${soVtl(t.dm, 6)} ${dvt}`,
    ...(t.quyDoi ? [`Quy đổi ${chuQuyDoi(t.quyDoi, dvt)}`] : []),
    ...(t.khongSo ? [`Không so: ${g(t.khongSo)}`] : []),
    ...(ma.length > 0 ? [`Mã ${ma.join(', ')}`] : []),
    ...(t.ghiChu ? [`Ghi chú: ${g(t.ghiChu)}`] : []),
  ]
}

const DAU_THEM = 'Thêm dòng'

/** Nhật ký của lượt THÊM: nhóm + mọi thứ đã gõ. */
export const chuThemDong = (nhom: string, t: TruongDong, ma: string[]): string[] => [
  `${DAU_THEM} · ${g(nhom)}`,
  ...keDong(t, ma),
]

/** Dòng nhật ký này có phải lượt thêm dòng không — có thì lịch sử khỏi kể "Thêm tay" lần nữa. */
export const laChuThem = (doi: string[]): boolean => !!doi[0]?.startsWith(DAU_THEM)

/**
 * Nhật ký của lượt XOÁ (Q7: lịch sử giữ dòng đã xoá): chụp đủ nhóm, quy cách, định mức,
 * quy đổi, mã — đủ để gõ lại đúng dòng đó nếu xoá nhầm. Tên dòng nằm ở cột riêng của
 * nhật ký.
 */
export const chuXoaDong = (nhom: string, t: TruongDong, ma: string[]): string[] => [
  `Xoá dòng · ${g(nhom)}`,
  ...keDong(t, ma),
]

/**
 * Câu hỏi lại trước khi xoá một dòng (Q7): xoá gì khỏi bảng kê của sản phẩm nào, và hệ
 * quả lên lệnh đang mở. Hệ quả tách ba mảnh để màn in con số bằng chữ đều nét:
 * `dau` + `so` + `duoi`.
 *   · `coSo` = vật tư đang có số cần ở lệnh (không "không so", không trống định mức);
 *   · `donMatDong` = số đơn đã đặt sẽ không còn dòng bảng kê nào để tựa (đây là dòng
 *     cuối cùng của vật tư) — chúng sang "Đơn ngoài bảng kê".
 */
export function cauXoaDong(x: {
  ten: string
  sp: string
  canSp: number | null
  dvt: string
  coSo: boolean
  donMatDong: number
}): { hoi: string; dau: string; so: string | null; duoi: string } {
  // Dòng không so, hoặc còn trống định mức, thì không góp số nào vào "cần của lệnh".
  const giam = x.coSo && x.canSp != null
  const dvt = g(x.dvt)
  const sau = [
    ...(x.donMatDong > 0 ? [`${x.donMatDong} đơn đã đặt sang “Đơn ngoài bảng kê”`] : []),
    'lịch sử giữ lại dòng',
  ].join(' · ')
  return {
    hoi: `Xoá “${g(x.ten)}” khỏi bảng kê của ${x.sp}?`,
    dau: giam ? 'Cần của lệnh giảm ' : 'Số cần của lệnh không đổi',
    so: giam ? soVtl(x.canSp) : null,
    duoi: `${giam && dvt ? ` ${dvt}` : ''} · ${sau}`,
  }
}

// ── giờ ──────────────────────────────────────────────────────────────────────

const GIO_GON = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** "23/12 10:41" theo giờ Việt Nam — mốc rà, mốc sửa. Chuỗi hỏng thì trả rỗng. */
export function gioGonVn(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = Object.fromEntries(GIO_GON.formatToParts(d).map((x) => [x.type, x.value]))
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`
}

// ── hình dữ liệu giữa màn và máy chủ ─────────────────────────────────────────

/** PATCH /api/dept/supply/bang-ke-mua/[id] — một lượt Lưu của một dòng bảng kê. */
export type LuuDongBody = {
  /** `VtlDong.phienBan` lúc mở ngăn — khác bản đang lưu thì máy chủ từ chối (409). */
  phien_ban: string
  /** id mã vật tư gắn thêm (kể cả mã gợi ý được chọn). */
  them: string[]
  /** id mã vật tư gỡ khỏi dòng. */
  bo: string[]
  /** Dòng của các sản phẩm khác dùng chung vật tư: nhận cùng lượt đổi mã và trường chung. */
  ap_cho: string[]
  /** true = đánh dấu đã rà · false = bỏ đã rà · null = giữ nguyên. */
  da_ra: boolean | null
  /**
   * Các trường ĐỔI của dòng (chỉ gửi trường đổi). Dòng `ap_cho` nhận phần
   * `TRUONG_CHUNG` của nó.
   */
  truong?: Partial<TruongDong>
}

/** POST /api/dept/supply/bang-ke-mua — thêm MỘT dòng vào bảng kê của một sản phẩm. */
export type ThemDongBody = {
  product_id: string
  nhom: string
  /** Mọi trường của dòng mới (không phải "phần đổi" như lượt Lưu). */
  truong: TruongDong
  /** id mã vật tư gắn cho dòng, như mã đã chọn. */
  ma: string[]
  da_ra: boolean
}

/** DELETE /api/dept/supply/bang-ke-mua/[id] — xoá một dòng; mang phiên bản như lượt Lưu. */
export type XoaDongBody = { phien_ban: string }

/** Một lượt sửa trong lịch sử của dòng (0330). */
export type LichSuDong = { luc: string; ai: string | null; doi: string[] }

/** Dòng đầu của lịch sử: dòng bảng kê được tạo ra thế nào. */
export const chuNguon = (loai: string | null): string =>
  loai === 'file_bom' ? 'Nạp từ file BOM' : loai === 'po' ? 'Lấy từ đơn mua' : 'Thêm tay'
