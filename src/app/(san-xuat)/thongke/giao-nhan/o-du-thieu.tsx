'use client'

import { BAC_NHAN, phanTram, trangO, type DtSo } from '@/lib/du-thieu'
import { cx, fmt } from './giao-nhan.shared'

/**
 * MỘT Ô ĐỦ / THIẾU (B1, bản vẽ CDbbzH7k…, duyệt A1–A5 12/12/2026) — dùng chung cho
 * Theo lệnh và tab Đủ / thiếu của trang lệnh. Số = còn thiếu ở bậc chính (A1);
 * vạch dưới = % đã nhận đạt (C3); mép vàng = có hàng xong chưa giao; xám = chưa làm; "đủ"
 * xanh. Bậc phụ (vd chi tiết rời đi qua Hàn cùng cụm) ghi số mũ + tooltip — không
 * cộng dọc khác đơn vị.
 */
export function ODuThieu({
  so,
  chon,
  onClick,
}: {
  so: DtSo[] | undefined
  chon?: boolean
  onClick?: () => void
}) {
  if (!so?.length) return <td className="na">—</td>
  const s = so[0]
  const tr = trangO(s)
  const phu = so.slice(1)
  const title = so
    .map(
      (x) =>
        `${BAC_NHAN[x.bac]}: cần ${fmt(x.need)} · xong ${fmt(x.done)} · đã giao ${fmt(x.shipped)} · nhận đạt ${fmt(x.nhan)} · còn thiếu ${fmt(x.thieu)}`,
    )
    .join('\n')
  return (
    <td
      className={cx(
        'dt',
        tr === 'du' && 'du',
        tr === 'cho' && 'cho',
        tr === 'chua' && 'chua',
        chon && 'chon',
      )}
      title={title}
      onClick={onClick}
    >
      {tr === 'du' ? 'đủ' : fmt(s.thieu)}
      {phu.length > 0 && <sup>+{phu.length}</sup>}
      <i aria-hidden>
        <b style={{ width: `${phanTram(s)}%` }} />
      </i>
    </td>
  )
}

/** Đơn vị của cột công đoạn: bậc chính hay gặp nhất trong các ô của cột. */
export function bacCot(cells: (DtSo[] | undefined)[]): string {
  const dem = new Map<string, number>()
  for (const c of cells) if (c?.length) dem.set(c[0].bac, (dem.get(c[0].bac) ?? 0) + 1)
  const top = [...dem].sort((a, b) => b[1] - a[1])[0]
  return top ? BAC_NHAN[top[0] as DtSo['bac']] : ''
}

/** Chú giải đặt trên bảng. */
export function ChuGiaiDt() {
  return (
    <div className="sx-dt-leg">
      <span>
        Ô = <b style={{ color: 'var(--sx-ink)' }}>còn thiếu</b> = cần − công đoạn sau đã
        nhận đạt
      </span>
      <span>
        <u />% đã nhận đạt
      </span>
      <span>
        <em />
        có hàng xong chưa giao
      </span>
      <span style={{ color: 'var(--sx-done)', fontWeight: 600 }}>đủ</span>
      <span style={{ color: 'var(--sx-empty)' }}>xám = chưa làm</span>
    </div>
  )
}
