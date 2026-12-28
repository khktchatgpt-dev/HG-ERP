import type { KlLineIn } from './khoi-luong'
import { tallyLineStages, type UnitTally } from './line-stage-tally'
import type { Counting } from './stage-config'

/**
 * ĐẾM GỘP ĐỢT — số theo từng cụm / chi tiết của một mã, cộng mọi đợt xuất của mã đó.
 *
 * Vì sao không dùng thẳng `khoiLuongOf`: hàm đó chặn trần theo DÒNG (một đợt xuất), nên
 * phôi cắt trước cho đợt sau bị coi là làm dư, còn cụm thật sự dư lại bị cụm thiếu cùng
 * dòng bù mất. Đo 28/12/2026 ở 02 ROSCO: báo dư 25.551 chi tiết phôi, thật chỉ 4.572; cụm
 * "Chân giữa" hàn dư 241 thì không báo. Đường đếm từng dòng vẫn là `tallyLineStages`.
 */
export type HangDem = {
  ma: string
  level: UnitTally['level']
  unit: string
  /** Cụm chứa chi tiết; null = chính nó là cụm / cả sản phẩm. */
  cum: string | null
  ten: string
  /** Khoá của hàng trong một mã (cụm + tên + thứ tự trùng). */
  khoa: string
  /** Các dòng bảng chi tiết (mỗi đợt một dòng) gộp vào hàng này. */
  ids: string[]
  /** Tổng số bộ của các đợt có hàng này. */
  bo: number
  cd: Record<string, { needed: number; done: number }>
}

/** Số gộp của một công đoạn theo đơn vị. `xong` đã chặn trần TỪNG cụm / chi tiết. */
export type SoGop = UnitTally & { xong: number; du: number }

const r2 = (n: number) => Math.round(n * 100) / 100

export function demHang(
  lines: KlLineIn[],
  plannedByLine: Map<string, string[]>,
  done: Map<string, number>,
  counting: Counting,
): HangDem[] {
  const out = new Map<string, HangDem>()
  for (const l of lines) {
    // Hai chi tiết trùng cả cụm lẫn tên trong một bảng thì phân biệt bằng thứ tự.
    const lan = new Map<string, number>()
    const cuaId = new Map<string, { cum: string | null; khoa: string }>()
    for (const c of l.comps) {
      const goc = `${c.cluster ?? ''}|${c.name}`
      const n = (lan.get(goc) ?? 0) + 1
      lan.set(goc, n)
      cuaId.set(c.id, { cum: c.cluster ?? null, khoa: `${goc}|${n}` })
    }
    tallyLineStages(
      l.comps,
      plannedByLine.get(l.id),
      done,
      counting,
      l.unit,
      (stage, row, level, unit) => {
        const c = cuaId.get(row.id)
        const k = `${l.product_code}|${level}|${unit}|${c?.khoa ?? row.name}`
        let h = out.get(k)
        if (!h) {
          h = {
            ma: l.product_code,
            level,
            unit,
            cum: level === 'part' ? (c?.cum ?? null) : null,
            ten: row.name,
            khoa: `${level}|${c?.khoa ?? row.name}`,
            ids: [],
            bo: 0,
            cd: {},
          }
          out.set(k, h)
        }
        if (!h.ids.includes(row.id)) {
          h.ids.push(row.id)
          h.bo = r2(h.bo + Number(l.qty))
        }
        const o = (h.cd[stage] ??= { needed: 0, done: 0 })
        o.needed = r2(o.needed + row.needed)
        o.done = r2(o.done + row.done)
      },
    )
  }
  return [...out.values()]
}

const BAC: Record<UnitTally['level'], number> = { unit: 0, cluster: 1, part: 2 }

/** Cộng các hàng theo đơn vị ở một công đoạn. */
export function soGop(hang: HangDem[], stage: string): SoGop[] {
  const out: SoGop[] = []
  for (const h of hang) {
    const o = h.cd[stage]
    if (!o) continue
    let s = out.find((x) => x.level === h.level && x.unit === h.unit)
    if (!s) {
      s = { level: h.level, unit: h.unit, needed: 0, done: 0, xong: 0, du: 0 }
      out.push(s)
    }
    s.needed = r2(s.needed + o.needed)
    s.done = r2(s.done + o.done)
    s.xong = r2(s.xong + Math.min(o.done, o.needed))
    s.du = r2(s.du + Math.max(o.done - o.needed, 0))
  }
  return out.sort((a, b) => BAC[a.level] - BAC[b.level])
}

/**
 * Công đoạn sau ghi nhiều hơn công đoạn trước bao nhiêu, so TỪNG cụm / chi tiết (cộng cả
 * mã thì cụm thiếu che cụm thừa). > 0 là sổ công đoạn trước ghi thiếu hoặc ghi nhầm.
 */
export function sauHonTruoc(hang: HangDem[], truoc: string, sau: string): number {
  return r2(
    hang.reduce((a, h) => {
      const [t, s] = [h.cd[truoc], h.cd[sau]]
      return t && s ? a + Math.max(s.done - t.done, 0) : a
    }, 0),
  )
}
