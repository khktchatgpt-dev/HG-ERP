import { khongDau, khopDuoiTen } from '@/lib/cham-cong/ghep-ten'

type MaVao = {
  id: string
  may: string
  ma: string
  ten: string | null
  dau: string
  cuoi: string
  luot: number
}
/** Một người trên máy: cùng ID + cùng tên ở .204 và .205 là MỘT dòng để chọn. */
export type NhomId = Omit<MaVao, 'id' | 'may'> & { ids: string[]; may: string[] }

export function gomIdMay(ds: MaVao[]): NhomId[] {
  const m = new Map<string, NhomId>()
  for (const { id, may, ...g } of ds) {
    const k = `${g.ma}|${khongDau(g.ten)}`
    const co = m.get(k)
    if (!co) m.set(k, { ...g, ids: [id], may: [may] })
    else {
      co.ids.push(id)
      co.may.push(may)
      co.luot += g.luot
      if (g.dau < co.dau) co.dau = g.dau
      if (g.cuoi > co.cuoi) co.cuoi = g.cuoi
    }
  }
  return [...m.values()]
}

/**
 * Thứ tự bày trong hộp Tuyển vào: đang chọn → tên khớp người đang gõ (một người có thể mang 7048
 * ở máy cũ và 32 ở máy mới, phải chọn CẢ HAI) → còn lại. Ô lọc theo số hoặc tên.
 */
export function xepIdMay(
  ds: NhomId[],
  chon: string[],
  hoTen: string,
  loc: string,
): NhomId[] {
  const dangChon = (g: NhomId) => g.ids.some((i) => chon.includes(i))
  const ten = [hoTen, ...ds.filter(dangChon).map((g) => g.ten ?? '')].filter((t) =>
    t.trim(),
  )
  const hang = (g: NhomId) =>
    dangChon(g) ? 0 : ten.some((t) => khopDuoiTen(t, g.ten)) ? 1 : 2
  const q = khongDau(loc)
  return ds
    .filter((g) => dangChon(g) || !q || khongDau(`${g.ma} ${g.ten ?? ''}`).includes(q))
    .map((g, i) => ({ g, i, h: hang(g) }))
    .sort((a, b) => a.h - b.h || a.i - b.i)
    .map((x) => x.g)
}
