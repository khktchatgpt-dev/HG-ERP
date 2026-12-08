/**
 * NGUỒN GIẢ PostgREST cho test tầng repo — CẮT Y NHƯ THẬT.
 *
 * PostgREST trả tối đa 1.000 dòng mỗi lượt ĐỌC và im lặng: `.limit(5000)` hay
 * không xin giới hạn nào cũng chỉ về 1.000 dòng. Test repo mà mock cả repo thì
 * không bao giờ thấy bẫy này (08/12/2026: chặn trùng tên vật tư chỉ so được 1.000
 * mã đầu của nhóm, 8 mã nhôm bị tạo hai lần). Nguồn giả này giữ đúng cái trần đó,
 * nên hàm nào đọc một lượt rồi tin là đủ sẽ ra thiếu ngay trong test.
 *
 * Dùng:
 *   const nguon = vi.hoisted(() => ({ bang: {}, luot: [], loi: null }) as NguonGia)
 *   vi.mock('@/server/db', async () => {
 *     const { dbGia } = await import('@/test/postgrest-gia')
 *     return { db: () => dbGia(nguon) }
 *   })
 *
 * Lọc thật: eq · neq · is · in · gt/gte/lt/lte · not(cột, 'is', null). `or()` và
 * `select()` KHÔNG lọc gì — dữ liệu test tự bày đúng tập cần đọc. Không có
 * `.order()` thì giữ thứ tự chèn. Mỗi lượt đọc ghi lại vào `nguon.luot`.
 */
export type DongGia = Record<string, unknown>

export type LuotGia = {
  bang: string
  /** Cột đã `.order()`, theo thứ tự gọi. */
  order: string[]
  range: [number, number] | null
  limit: number | null
  /** cột → số giá trị đưa vào `.in()` (canh bẫy độ dài URL). */
  in: Record<string, number>
}

export type NguonGia = {
  bang: Record<string, DongGia[]>
  luot: LuotGia[]
  /** Khác null → mọi lượt đọc trả lỗi này. */
  loi: string | null
}

export const TRAN_POSTGREST = 1000

type KetQua = { data: DongGia[] | null; error: { message: string } | null }

function soSanh(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1 // null đứng cuối, như Postgres khi xếp tăng
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  const x = String(a)
  const y = String(b)
  return x < y ? -1 : x > y ? 1 : 0
}

export function dbGia(nguon: NguonGia) {
  return {
    from(bang: string) {
      let rows = nguon.bang[bang] ?? []
      let tu = 0
      let den = Infinity
      let gioiHan = Infinity
      const xep: { cot: string; tang: boolean }[] = []
      const luot: LuotGia = { bang, order: [], range: null, limit: null, in: {} }
      const loc = (giu: (r: DongGia) => boolean) => {
        rows = rows.filter(giu)
        return q
      }
      const q = {
        select: () => q,
        or: () => q,
        eq: (cot: string, v: unknown) => loc((r) => r[cot] === v),
        neq: (cot: string, v: unknown) => loc((r) => r[cot] !== v),
        is: (cot: string, v: unknown) => loc((r) => (r[cot] ?? null) === v),
        in: (cot: string, vs: readonly unknown[]) => {
          luot.in[cot] = vs.length
          return loc((r) => vs.includes(r[cot]))
        },
        gt: (cot: string, v: unknown) => loc((r) => soSanh(r[cot], v) > 0),
        gte: (cot: string, v: unknown) => loc((r) => soSanh(r[cot], v) >= 0),
        lt: (cot: string, v: unknown) => loc((r) => soSanh(r[cot], v) < 0),
        lte: (cot: string, v: unknown) => loc((r) => soSanh(r[cot], v) <= 0),
        not: (cot: string, phep: string, v: unknown) =>
          phep === 'is' && v === null ? loc((r) => r[cot] != null) : q,
        order: (cot: string, o?: { ascending?: boolean }) => {
          xep.push({ cot, tang: o?.ascending !== false })
          luot.order.push(cot)
          return q
        },
        limit: (n: number) => {
          gioiHan = n
          luot.limit = n
          return q
        },
        range: (a: number, b: number) => {
          tu = a
          den = b
          luot.range = [a, b]
          return q
        },
        then: <A, B = never>(
          xong?: ((kq: KetQua) => A | PromiseLike<A>) | null,
          hong?: ((ly: unknown) => B | PromiseLike<B>) | null,
        ): Promise<A | B> => {
          nguon.luot.push(luot)
          let kq: KetQua
          if (nguon.loi) kq = { data: null, error: { message: nguon.loi } }
          else {
            const daXep = xep.length
              ? [...rows].sort((a, b) => {
                  for (const { cot, tang } of xep) {
                    const s = soSanh(a[cot], b[cot])
                    if (s !== 0) return tang ? s : -s
                  }
                  return 0
                })
              : rows
            const het = Math.min(den + 1, tu + gioiHan, tu + TRAN_POSTGREST)
            kq = { data: daXep.slice(tu, het), error: null }
          }
          return Promise.resolve(kq).then(xong, hong)
        },
      }
      return q
    },
  }
}

/** Các lượt đọc một bảng — tiện cho `expect(luotCua(nguon, 'x')).toHaveLength(2)`. */
export function luotCua(nguon: NguonGia, bang: string): LuotGia[] {
  return nguon.luot.filter((l) => l.bang === bang)
}
