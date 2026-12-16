/**
 * ĐẦU VÀO CHỜ LÀM tại công đoạn ghép (bản vẽ FWUQk21p4iJwJeBP8oSP4v, duyệt Q1–Q6
 * 11/12/2026). Thuần, có test.
 *
 * Chép backflush của SAP (gán linh kiện vào công đoạn + CO11N) / Dynamics
 * (flushing principle: trừ lúc xong, phế cũng trừ) / Odoo (bảng Cần · Đã dùng ·
 * Còn của work order): ghi sổ N cụm ở tổ ghép (đạt + phế) là TỰ TRỪ N × định
 * mức từng chi tiết khỏi phần tổ đó đã nhận — không phiếu quy đổi (Q1). Chặng
 * thành phẩm cùng hàm: "cha" là bộ, "con" là cụm (Q5).
 *
 *   Đã dùng  = Σ_dòng SP (cha đã ghi × tổng cần con / tổng cần cha)
 *   Còn      = đã nhận − đã dùng (âm được — Q2: cảnh báo, không chặn)
 *   Đủ cho   = floor(còn / định mức) cha
 *   Ráp thêm = min "đủ cho" mọi con, kẹp trần (cần − đã ghi) — cùng tỉ lệ
 *              `headReceived` của Ghi sản lượng / Hồ sơ lệnh.
 *
 * Q4: con đã âm mà CHƯA NHẬN GÌ (nhận = 0) là "chưa thấy về" — bày xám, không đỏ
 * (đo 11/12: 99 / 123 dòng âm là chi tiết Phôi chưa ghi lần nào). Chỉ âm khi đã
 * có nhận mới là "thiếu".
 */

import { khoaCum } from './khoa-cum'

const r3 = (x: number) => Math.round(x * 1000) / 1000
const EPS = 0.0005

/** Một dòng con (chi tiết vào cụm / cụm vào bộ) của MỘT dòng SP. */
export type DauVaoConVao = {
  /** Khoá gộp con giữa các dòng SP cùng mã (tên đã chuẩn hoá). */
  key: string
  name: string
  spec: string | null
  unit: string
  /** Đã nhận tới công đoạn ghép (`receivedOrFallback`) — null = không có khái niệm nhận. */
  received: number | null
  /** Tổng cần của con cho cả dòng SP (`calcComponent().total_needed`). */
  total: number
}

/** Một nhóm ghép (cụm ở công đoạn ghép / bộ ở đầu chặng thành phẩm) của MỘT dòng SP. */
export type DauVaoNhomVao = {
  lsx_id: string
  product_code: string
  stage: string
  /** Khoá cha trong mã SP (tên cụm chuẩn hoá, hoặc "bo" cho thành phẩm). */
  key: string
  ten: string
  unit: string
  /** Tổng cần của cha cho dòng SP. */
  can: number
  /** Cha đã ghi ở công đoạn này — ĐẠT + PHẾ (Q1). */
  ghi: number
  cons: DauVaoConVao[]
}

export type DauVaoTrangThai = 'con' | 'thieu' | 'chua_ve'

export type DauVaoCon = {
  key: string
  name: string
  spec: string | null
  unit: string
  /** Định mức con / một cha (gộp dòng: Σ tổng cần con / Σ tổng cần cha). */
  dm: number
  nhan: number
  dung: number
  con: number
  /** Số cha phần còn lại đủ làm — null khi âm. */
  du_cho: number | null
  trang_thai: DauVaoTrangThai
}

export type DauVaoNhom = {
  /** `lsx|mã SP|công đoạn|cha`. */
  id: string
  lsx_id: string
  product_code: string
  stage: string
  key: string
  ten: string
  unit: string
  can: number
  ghi: number
  cons: DauVaoCon[]
  /** Cha còn ráp thêm được — null khi có con thiếu / chưa thấy về. */
  rap_them: number | null
  /** Tên con chậm nhất (quyết định `rap_them`). */
  cham: string | null
  so_thieu: number
  so_chua_ve: number
}

export const trangThaiCon = (nhan: number, con: number): DauVaoTrangThai =>
  con >= -EPS ? 'con' : nhan <= EPS ? 'chua_ve' : 'thieu'

/**
 * Gộp nhóm từng dòng SP thành nhóm theo (lệnh · mã SP · công đoạn · cha) — số
 * theo MÃ, không chia đợt (chủ dự án 10/12/2026). Con không có khái niệm nhận ở
 * mọi dòng (`received` null) bị bỏ: không bịa đầu vào.
 */
export function gopDauVao(nhoms: DauVaoNhomVao[]): DauVaoNhom[] {
  type ConAcc = {
    key: string
    name: string
    spec: string | null
    unit: string
    nhan: number
    dung: number
    total: number
    canCha: number
    coNhan: boolean
  }
  type Acc = Omit<DauVaoNhomVao, 'cons'> & { cons: Map<string, ConAcc> }
  const m = new Map<string, Acc>()
  for (const n of nhoms) {
    if (n.can <= 0) continue
    const id = `${n.lsx_id}|${n.product_code}|${n.stage}|${n.key}`
    let a = m.get(id)
    if (!a) {
      a = { ...n, can: 0, ghi: 0, cons: new Map() }
      m.set(id, a)
    }
    a.can += n.can
    a.ghi += n.ghi
    for (const c of n.cons) {
      if (c.total <= 0) continue
      let x = a.cons.get(c.key)
      if (!x) {
        x = {
          key: c.key,
          name: c.name,
          spec: c.spec,
          unit: c.unit,
          nhan: 0,
          dung: 0,
          total: 0,
          canCha: 0,
          coNhan: false,
        }
        a.cons.set(c.key, x)
      }
      x.nhan += c.received ?? 0
      x.coNhan ||= c.received != null
      x.dung += (n.ghi * c.total) / n.can
      x.total += c.total
      x.canCha += n.can
    }
  }
  const out: DauVaoNhom[] = []
  for (const [id, a] of m) {
    const cons: DauVaoCon[] = [...a.cons.values()]
      .filter((x) => x.coNhan)
      .map((x) => {
        const dm = x.total / x.canCha
        const nhan = r3(x.nhan)
        const dung = r3(x.dung)
        const con = r3(nhan - dung)
        const trang_thai = trangThaiCon(nhan, con)
        return {
          key: x.key,
          name: x.name,
          spec: x.spec,
          unit: x.unit,
          dm: r3(dm),
          nhan,
          dung,
          con,
          du_cho:
            con >= -EPS && dm > 0 ? Math.floor((Math.max(0, con) + EPS) / dm) : null,
          trang_thai,
        }
      })
    if (!cons.length) continue
    const so_thieu = cons.filter((c) => c.trang_thai === 'thieu').length
    const so_chua_ve = cons.filter((c) => c.trang_thai === 'chua_ve').length
    let rap_them: number | null = null
    let cham: string | null = null
    if (!so_thieu && !so_chua_ve) {
      for (const c of cons) {
        if (rap_them == null || (c.du_cho ?? 0) < rap_them) {
          rap_them = c.du_cho ?? 0
          cham = c.name
        }
      }
      rap_them = Math.min(rap_them ?? 0, Math.max(0, Math.floor(a.can - a.ghi + EPS)))
    }
    out.push({
      id,
      lsx_id: a.lsx_id,
      product_code: a.product_code,
      stage: a.stage,
      key: a.key,
      ten: a.ten,
      unit: a.unit,
      can: r3(a.can),
      ghi: r3(a.ghi),
      cons,
      rap_them,
      cham,
      so_thieu,
      so_chua_ve,
    })
  }
  return out
}

/** Tóm tắt một mã SP ở một công đoạn cho tầng 2 (một hàng một SP). */
export type DauVaoSp = {
  product_code: string
  stage: string
  nhoms: { ten: string; rap_them: number | null }[]
  so_thieu: number
  so_chua_ve: number
  /** Số con còn dư (> 0) — hàng chờ ráp hoặc lẻ. */
  so_du: number
}

/** Hàng tầng 2 có gì để xem (thiếu, chưa thấy về, hoặc còn con dư). */
export const coDauVao = (s: Pick<DauVaoSp, 'so_thieu' | 'so_chua_ve' | 'so_du'>) =>
  s.so_thieu + s.so_chua_ve + s.so_du > 0

/** Tầng 2: một lệnh → mỗi (mã SP × công đoạn) một hàng; SP có chi tiết thiếu lên đầu. */
export function dauVaoTheoSp(
  nhoms: DauVaoNhom[],
  lsxId: string,
  stageOrder: string[],
): DauVaoSp[] {
  const m = new Map<string, DauVaoSp>()
  for (const n of nhoms) {
    if (n.lsx_id !== lsxId) continue
    const k = `${n.product_code}|${n.stage}`
    let s = m.get(k)
    if (!s) {
      s = {
        product_code: n.product_code,
        stage: n.stage,
        nhoms: [],
        so_thieu: 0,
        so_chua_ve: 0,
        so_du: 0,
      }
      m.set(k, s)
    }
    s.nhoms.push({ ten: n.ten, rap_them: n.rap_them })
    s.so_thieu += n.so_thieu
    s.so_chua_ve += n.so_chua_ve
    s.so_du += n.cons.filter((c) => c.con > EPS).length
  }
  const cd = (x: string) => {
    const i = stageOrder.indexOf(x)
    return i < 0 ? 999 : i
  }
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  return [...m.values()].sort(
    (a, b) =>
      Number(b.so_thieu > 0) - Number(a.so_thieu > 0) ||
      cd(a.stage) - cd(b.stage) ||
      cmp(a.product_code, b.product_code),
  )
}

/**
 * Câu báo TRƯỚC khi ghi N cha (Q2 — bước Ghi sản lượng): con nào bị trừ bao
 * nhiêu, con nào sẽ âm thêm. Không chặn.
 */
export function seTru(
  n: Pick<DauVaoNhom, 'cons'>,
  soCha: number,
): { name: string; tru: number; con_sau: number; am: boolean }[] {
  return n.cons.map((c) => {
    const tru = r3(soCha * c.dm)
    const con_sau = r3(c.con - tru)
    return { name: c.name, tru, con_sau, am: con_sau < -EPS }
  })
}

/** Một dòng đang gõ ở Ghi sản lượng, đủ để tìm nhóm ghép của nó. */
export type DongGo = {
  lsx_id: string
  product_code: string
  kind: 'part' | 'assembly'
  cluster: string | null
  /** Đạt + phế đang gõ (Q1: phế cũng trừ). */
  so: number
}

/** Khoá cha của một dòng gộp ở công đoạn đang ghi: cụm thật theo tên, còn lại là bộ. */
const khoaCha = (cluster: string | null) => (cluster ? `cum|${khoaCum(cluster)}` : 'bo')

/**
 * Dòng báo TRƯỚC khi ghi (khung 4 bản vẽ FWUQk21p…, Q2): gom số đang gõ theo
 * nhóm ghép (mọi đợt cùng mã cộng lại), rồi `seTru`. Dòng chi tiết, hoặc cụm
 * không có nhóm đầu vào (BOM phẳng), không sinh câu báo.
 */
export function baoTruTheoDong(
  nhoms: DauVaoNhom[],
  stage: string,
  dong: DongGo[],
): { n: DauVaoNhom; so: number; tru: ReturnType<typeof seTru> }[] {
  const byId = new Map(nhoms.map((n) => [n.id, n]))
  const m = new Map<string, { n: DauVaoNhom; so: number }>()
  for (const x of dong) {
    if (x.kind !== 'assembly' || x.so <= 0) continue
    const n = byId.get(`${x.lsx_id}|${x.product_code}|${stage}|${khoaCha(x.cluster)}`)
    if (!n) continue
    const o = m.get(n.id)
    if (o) o.so = r3(o.so + x.so)
    else m.set(n.id, { n, so: x.so })
  }
  return [...m.values()].map(({ n, so }) => ({ n, so, tru: seTru(n, so) }))
}
