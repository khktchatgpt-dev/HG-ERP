import { DEFAULT_ASSEMBLY_NAME } from '@/lib/default-assembly'
import { khoaCum } from '@/lib/khoa-cum'

/**
 * Hồ sơ SP ĐI THEO cả khi gỡ cụm trên lệnh (16/12/2026). Lưu bảng chi tiết ghi
 * ngược cụm lên hồ sơ (tạo cụm + gán chi tiết đang rời — 12/12/2026 Q4), nhưng
 * trước đây chỉ THÊM: gán nhầm rồi sửa trên lệnh thì hồ sơ vẫn giữ chỗ nhầm, lệnh
 * sau nạp từ hồ sơ mang cụm sai (đo thật trên BN0228HG lệnh 01 JAWOLL).
 *
 * Chỉ gỡ đúng phần LƯỢT LƯU NÀY đổi trên lệnh — so bảng trước / sau của chính
 * lệnh, không so lệnh với hồ sơ: cụm Kỹ thuật chia mà lệnh không đụng tới thì giữ.
 *  - `roi`: chi tiết trước nằm trong cụm X, nay rời hoặc sang cụm khác.
 *  - `boCum`: dòng CỤM X có trước, nay không còn.
 * Khoá chi tiết = tên + nhóm (cùng khoá với lượt gán ở technical.service). Mã
 * nhiều đợt: một cụm còn ở BẤT KỲ đợt nào của mã là chưa gỡ.
 */

export type DongCum = {
  kind?: 'part' | 'assembly' | null
  name: string
  cluster?: string | null
  group_code?: string | null
}

export type GoCum = {
  roi: { name: string; group_code: string | null; tu: string }[]
  boCum: string[]
}

const kCt = (name: string, g: string | null | undefined) => `${khoaCum(name)}|${g ?? ''}`
const laCumMacNhien = (ten: string) => khoaCum(ten) === khoaCum(DEFAULT_ASSEMBLY_NAME)

export function cumBoTrenLenh(truoc: readonly DongCum[], sau: readonly DongCum[]): GoCum {
  const cumCuaCt = (ds: readonly DongCum[]) => {
    const m = new Map<string, Set<string>>()
    for (const d of ds) {
      if (d.kind === 'assembly' || !d.cluster?.trim()) continue
      const k = kCt(d.name, d.group_code)
      if (!m.has(k)) m.set(k, new Set())
      m.get(k)!.add(khoaCum(d.cluster))
    }
    return m
  }
  const tenCum = (d: DongCum) => (d.cluster ?? d.name).trim()
  const sauCt = cumCuaCt(sau)
  const sauCum = new Set(
    sau.filter((d) => d.kind === 'assembly').map((d) => khoaCum(tenCum(d))),
  )

  const roi: GoCum['roi'] = []
  const daRoi = new Set<string>()
  for (const d of truoc) {
    if (d.kind === 'assembly' || !d.cluster?.trim() || laCumMacNhien(d.cluster)) continue
    const k = kCt(d.name, d.group_code)
    const x = khoaCum(d.cluster)
    if (sauCt.get(k)?.has(x) || daRoi.has(`${k}|${x}`)) continue
    daRoi.add(`${k}|${x}`)
    roi.push({ name: d.name, group_code: d.group_code ?? null, tu: d.cluster.trim() })
  }

  const boCum: string[] = []
  const daBo = new Set<string>()
  for (const d of truoc) {
    if (d.kind !== 'assembly') continue
    const ten = tenCum(d)
    const x = khoaCum(ten)
    if (!x || laCumMacNhien(ten) || sauCum.has(x) || daBo.has(x)) continue
    daBo.add(x)
    boCum.push(ten)
  }
  return { roi, boCum }
}
