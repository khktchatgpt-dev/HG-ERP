/**
 * SẢN PHẨM ĐI QUA một công đoạn — theo lộ trình KHAI RÕ ở hồ sơ SP
 * (`technical_product_clusters.stages`, 0288). Bản vẽ EQefhMcfPqMFK5B7L6AdUe Q3,
 * duyệt 22/12/2026: từ công đoạn trả lời được "Dán giấy đang áp cho mã nào" mà
 * không phải mở từng lệnh.
 *
 * CHỈ đếm cụm đã khai — cụm chưa khai (stages null) suy theo nhóm vật tư
 * (`lib/stage-route`), khung → Phôi · Hàn · Nguội · Sơn; đếm cả chúng thì Hàn
 * mang mọi SP khung còn Dán giấy vẫn 4, hai nghĩa trong một cột. Màn ghi rõ
 * "khai ở hồ sơ SP". Danh sách và hồ sơ công đoạn dùng CÙNG hàm này.
 */
export type CumKhai = { product_id: string; stages: readonly string[] | null }

export type SpInfo = { code: string; name: string; customer_name: string | null }

export type SpDiQua = SpInfo & {
  product_id: string
  /** Số cụm của SP khai đi qua công đoạn. */
  cum_qua: number
  /** Tổng số cụm của SP (cả cụm chưa khai). */
  cum_tong: number
}

export function spDiQuaTheoCongDoan(
  cums: readonly CumKhai[],
  sp: ReadonlyMap<string, SpInfo>,
): Record<string, SpDiQua[]> {
  const tong = new Map<string, number>()
  for (const c of cums) tong.set(c.product_id, (tong.get(c.product_id) ?? 0) + 1)

  // công đoạn → SP → số cụm qua
  const qua = new Map<string, Map<string, number>>()
  for (const c of cums) {
    for (const st of new Set(c.stages ?? [])) {
      const m = qua.get(st) ?? new Map<string, number>()
      m.set(c.product_id, (m.get(c.product_id) ?? 0) + 1)
      qua.set(st, m)
    }
  }

  const out: Record<string, SpDiQua[]> = {}
  for (const [st, m] of qua) {
    out[st] = [...m]
      .flatMap(([product_id, n]) => {
        const info = sp.get(product_id)
        return info
          ? [{ ...info, product_id, cum_qua: n, cum_tong: tong.get(product_id) ?? n }]
          : []
      })
      .sort((a, b) => a.code.localeCompare(b.code))
  }
  return out
}

/* ── THÊM / BỚT một mã ở hồ sơ công đoạn (B3, 22/12/2026) ─────────────────────
   Ghi vào lộ trình CỤM ở hồ sơ SP — cùng chỗ Lưu định hình ghi ngược lên. Lệnh MỚI
   theo; lệnh đang chạy giữ bản chụp riêng (màn bày lệnh nào còn thiếu). */

/** Một cụm ở hồ sơ SP + nhóm vật tư của các chi tiết trong cụm. */
export type CumHoSo = {
  id: string
  stages: readonly string[] | null
  groups: readonly string[]
}

type CapDem = 'part' | 'cluster' | 'unit'

/** Lộ trình hiệu lực của cụm: khai thì theo khai, chưa khai thì hợp lộ trình nhóm vật tư. */
export function tuyenCum(
  c: CumHoSo,
  routeForGroup: (g: string) => readonly string[],
  order: readonly string[],
): string[] {
  if (c.stages && c.stages.length) return [...c.stages]
  const u = new Set(c.groups.flatMap((g) => [...routeForGroup(g)]))
  return order.filter((s) => u.has(s))
}

export type GhiDiQua = { writes: { id: string; stages: string[] }[] } | { chan: string }

/**
 * Cụm nào đổi và đổi thành gì khi THÊM (`them`) / BỚT công đoạn `s` cho một mã.
 *   - đếm BỘ: không khai theo mã (mọi SP qua) → chặn;
 *   - thêm, đếm CỤM: vào cụm đang chạy ít nhất một công đoạn đếm cụm (cụm khung —
 *     cụm nệm / vải không qua công đoạn cụm nào thì không nhận); không có thì mọi cụm;
 *   - thêm, đếm CHI TIẾT: vào cụm có chi tiết thuộc nhóm "áp cho"; chưa khai "áp
 *     cho" thì cụm đang có công đoạn đếm chi tiết;
 *   - bớt: khỏi mọi cụm có `s` trong lộ trình hiệu lực; cụm chưa khai thành khai
 *     (lộ trình nhóm trừ `s`). Cụm còn rỗng thì chặn — rỗng nghĩa là "theo nhóm".
 * Lộ trình ghi ra luôn xếp theo thứ tự danh mục (`order`).
 */
export function ghiDiQua(p: {
  cums: readonly CumHoSo[]
  s: string
  ten: string
  them: boolean
  capDem: ReadonlyMap<string, CapDem>
  apCho: readonly string[]
  order: readonly string[]
  routeForGroup: (g: string) => readonly string[]
}): GhiDiQua {
  const { cums, s, ten, them, capDem, apCho, order } = p
  if (capDem.get(s) === 'unit')
    return { chan: `${ten} đếm theo bộ — mọi sản phẩm đều qua, không khai theo mã.` }
  if (!cums.length)
    return { chan: 'Hồ sơ SP chưa chia cụm — khai cụm ở Bảng chi tiết trước.' }
  const tuyen = new Map(cums.map((c) => [c.id, tuyenCum(c, p.routeForGroup, order)]))
  const xep = (xs: Iterable<string>) => {
    const u = new Set(xs)
    return order.filter((x) => u.has(x))
  }

  if (!them) {
    const writes: { id: string; stages: string[] }[] = []
    for (const c of cums) {
      const t = tuyen.get(c.id)!
      if (!t.includes(s)) continue
      const moi = t.filter((x) => x !== s)
      if (!moi.length)
        return {
          chan: `Bỏ ${ten} thì một cụm không còn công đoạn nào — sửa ở Bảng chi tiết của hồ sơ SP.`,
        }
      writes.push({ id: c.id, stages: moi })
    }
    return { writes }
  }

  const co = (c: CumHoSo, cap: CapDem) =>
    tuyen.get(c.id)!.some((x) => capDem.get(x) === cap)
  let dich: readonly CumHoSo[]
  if (capDem.get(s) === 'part') {
    const nhom = new Set(apCho.map((g) => g.toUpperCase()))
    dich = nhom.size
      ? cums.filter((c) => c.groups.some((g) => nhom.has(g.toUpperCase())))
      : cums.filter((c) => co(c, 'part'))
    if (!dich.length)
      return { chan: `Mã này không có chi tiết thuộc nhóm ${ten} áp cho.` }
  } else {
    const khung = cums.filter((c) => co(c, 'cluster'))
    dich = khung.length ? khung : cums
  }
  const writes = dich
    .filter((c) => !tuyen.get(c.id)!.includes(s))
    .map((c) => ({ id: c.id, stages: xep([...tuyen.get(c.id)!, s]) }))
  return { writes }
}
