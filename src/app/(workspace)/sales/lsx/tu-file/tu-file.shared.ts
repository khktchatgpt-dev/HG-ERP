import {
  SPEC_KEYS,
  type LineMatch,
  type MatchHow,
  type SheetLine,
  type SpecKey,
} from '@/lib/lsx-tu-file'

/** Bốn tab của bảng soát (bản vẽ B1). */
export type Tab = 'all' | 'ok' | 'block' | 'review'

export const TAB_LABEL: Record<Tab, string> = {
  all: 'Tất cả',
  ok: 'Khớp hồ sơ',
  block: 'Chưa khớp',
  review: 'Cần xem',
}

/** `warn` = dòng ngày xuất trước ngày nhận (B3 Q5) — vào tab Cần xem, không chặn. */
export function inTab(m: LineMatch, t: Tab, warn = false): boolean {
  if (t === 'all') return true
  if (t === 'ok') return m.status === 'ok' && !warn
  if (t === 'review') return m.status === 'review' || (warn && m.status === 'ok')
  return m.status === 'none' || m.status === 'many'
}

export const HOW_LABEL: Record<Exclude<MatchHow, null>, string> = {
  ma: 'theo mã',
  ten: 'theo tên',
  chon: 'chọn tay',
  ma11: 'theo mã khách gốc.11',
  lenh: 'theo lệnh trước',
}

/** Khoá một nhóm chi tiết: cùng mã gốc trong cùng PO (một mã gốc có thể ở nhiều PO). */
export const gocKey = (group: number, parent: string) => `${group}:${parent}`
export const gocDomId = (group: number, parent: string) => `tf-goc-${group}-${parent}`

export const SPEC_LABEL: Record<SpecKey, string> = {
  may: 'Mây',
  nem: 'Nệm',
  son: 'Sơn',
  kinh: 'Kính',
  go: 'Gỗ',
}

/** "30 cái + 2 bộ" — SL khác ĐVT không cộng dọc. */
export function sumByUnit(lines: SheetLine[]): string {
  const by = new Map<string, number>()
  for (const l of lines) by.set(l.unit || '?', (by.get(l.unit || '?') ?? 0) + l.qty)
  return [...by]
    .map(([u, n]) => `${n.toLocaleString('vi-VN')} ${u === '?' ? '' : u}`.trim())
    .join(' + ')
}

export const fmtDmy = (iso: string | null) =>
  iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—'

/** id phần tử của một dòng — câu chặn bấm được nhảy tới đây. */
export const rowDomId = (row: number) => `tf-dong-${row}`

/**
 * Năm quy cách gộp MỘT cột (Q1 vẽ lại 16/12): bày các mục có giá trị, cách nhau " · ";
 * giá trị chưa tự nói tên mục ("Màu đen" của Nệm) thì thêm "Nệm: ". `full` cho `title`.
 */
export function quyCach(specs: Partial<Record<SpecKey, string>>): {
  short: string
  full: string
} {
  const xs = SPEC_KEYS.filter((k) => specs[k]?.trim()).map((k) => {
    const v = specs[k]!.trim()
    const lb = SPEC_LABEL[k]
    return {
      short: v.toLowerCase().includes(lb.toLowerCase()) ? v : `${lb}: ${v}`,
      full: `${lb}: ${v}`,
    }
  })
  return {
    short: xs.map((x) => x.short).join(' · '),
    full: xs.map((x) => x.full).join('\n'),
  }
}
