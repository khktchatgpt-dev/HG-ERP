import { donSeTre } from '@/lib/lsx-don-tre'

/**
 * "VIỆC CẦN LÀM" của một lệnh, suy từ các ĐƠN MUA của nó (03/12/2026, bản vẽ
 * V3TnMB1etmsKTkA4g1Nn36). Chỉ đếm thứ nhìn thấy trên đơn — chưa đụng định mức
 * (xem ghi chú 03/10/2026: số thiếu/đủ theo định mức chưa đáng tin).
 *
 * Một đơn có thể dính nhiều việc (vừa chưa giao ai vừa chưa hẹn). Dải việc, ô
 * lọc của lưới đơn và chân lưới đều đếm bằng MỘT hàm này nên không lệch nhau.
 */
export type DonViec = {
  id: string
  status: string
  expected_at: string | null
  late: boolean
  assignee_name: string | null
}

export type ViecKey = 'qua_hen' | 'se_tre' | 'chua_hen' | 'chua_gui' | 'chua_giao'

export const VIEC_KEYS: ViecKey[] = [
  'qua_hen',
  'se_tre',
  'chua_hen',
  'chua_gui',
  'chua_giao',
]

/** Đơn đã chốt với NCC, đang chờ hàng về. */
const DANG_CHO_HANG = ['approved', 'ordered', 'confirmed', 'in_transit', 'partial']
/** Đơn còn sống: chưa về đủ, chưa huỷ. */
const CON_SONG = ['draft', 'pending_approval', ...DANG_CHO_HANG]

export function viecCuaDon(p: DonViec, moc: string | null): ViecKey[] {
  const out: ViecKey[] = []
  if (p.late && p.status !== 'received' && p.status !== 'cancelled') out.push('qua_hen')
  if (donSeTre(p, moc)) out.push('se_tre')
  if (DANG_CHO_HANG.includes(p.status) && !p.expected_at) out.push('chua_hen')
  if (p.status === 'draft' || p.status === 'pending_approval') out.push('chua_gui')
  if (CON_SONG.includes(p.status) && !p.assignee_name) out.push('chua_giao')
  return out
}

/** Số đơn của từng việc, và tập id để lọc lưới. */
export function demViec(
  pos: readonly DonViec[],
  moc: string | null,
): Record<ViecKey, { n: number; ids: Set<string> }> {
  const out = Object.fromEntries(
    VIEC_KEYS.map((k) => [k, { n: 0, ids: new Set<string>() }]),
  ) as Record<ViecKey, { n: number; ids: Set<string> }>
  for (const p of pos) {
    for (const k of viecCuaDon(p, moc)) {
      out[k].n++
      out[k].ids.add(p.id)
    }
  }
  return out
}

export const VIEC_NHAN: Record<ViecKey, { label: string; hint: string; tone: 'x' | 'w' }> =
  {
    qua_hen: {
      label: 'đơn quá hẹn',
      hint: 'NCC đã qua ngày hẹn mà hàng chưa về đủ — gọi NCC.',
      tone: 'x',
    },
    se_tre: {
      label: 'đơn sẽ trễ',
      hint: 'Đã chốt, hẹn về sau mốc vật tư của lệnh — xin NCC giao sớm hoặc báo kế hoạch.',
      tone: 'w',
    },
    chua_hen: {
      label: 'đơn chưa có ngày hẹn',
      hint: 'Đã chốt mà chưa ghi ngày hẹn về — hỏi NCC rồi ghi vào đơn.',
      tone: 'w',
    },
    chua_gui: {
      label: 'đơn chưa gửi NCC',
      hint: 'Còn nháp hoặc chờ duyệt — chưa tới tay NCC.',
      tone: 'w',
    },
    chua_giao: {
      label: 'đơn chưa giao ai phụ trách',
      hint: 'Chưa có người theo đơn — trưởng phòng giao.',
      tone: 'w',
    },
  }
