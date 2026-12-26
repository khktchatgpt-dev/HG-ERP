'use client'

import { money } from './don-chung-tu.shared'
import { hangMucSauDon } from './o-cho-viec'
import { QuyVnd } from './ty-gia-don'
import type { DonCtx } from './useDonChungTu'

/**
 * CHÂN ĐƠN LÚC SOẠN (bản vẽ): Tiền hàng (chưa VAT) · VAT · [hạng mục sau đơn này]
 * · TỔNG THANH TOÁN. Nút và câu "còn thiếu" đứng ở dòng tên, không lặp ở đây.
 */
export function ChanDonSoan({ d }: { d: DonCtx }) {
  const { header, totals } = d
  const cur = header.currency
  const hmSau =
    header.poType === 'standalone'
      ? hangMucSauDon(
          d.hangMuc.find((x) => x.id === header.projectId),
          totals.grandTotal,
          cur,
        )
      : null
  const K = 'text-[var(--ink-2)]'
  // Chiết khấu (0292) đứng đúng chỗ như phiếu: trước VAT thì trước ô VAT, sau VAT thì sau.
  const ck = totals.discountAmount > 0 && (
    <span>
      <span className={K}>
        Chiết khấu
        {header.discountUnit === 'pct' && header.discount !== ''
          ? ` ${header.discount}%`
          : ''}
        {header.discountAfterVat ? ' sau VAT' : ''}
      </span>{' '}
      <span className="font-mono text-[var(--stop)]">
        − {money(totals.discountAmount, cur)}
      </span>
    </span>
  )
  return (
    <div className="sticky bottom-0 z-[5] flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-[var(--line)] bg-[var(--surface-card)] px-4 py-2 text-[12.5px] text-[var(--ink)]">
      <span>
        <span className={K}>
          {header.inclVat ? 'Tiền hàng (đã gồm VAT)' : 'Tiền hàng (chưa VAT)'}
        </span>{' '}
        <span className="font-mono">{money(totals.subtotal, cur)}</span>
      </span>
      {!header.discountAfterVat && ck}
      <span>
        <span className={K}>
          VAT {header.vat === '' ? 0 : header.vat}%{header.inclVat ? ' (đã gồm)' : ''}
        </span>{' '}
        <span className="font-mono">{money(totals.vatAmount, cur)}</span>
      </span>
      {header.discountAfterVat && ck}
      {hmSau && <span className={K}>sau đơn này hạng mục lên {hmSau}</span>}
      <span className="ml-auto" />
      <QuyVnd h={header} tong={totals.grandTotal} />
      <span className="font-bold">
        TỔNG THANH TOÁN{' '}
        <span className="font-mono text-[16px] text-[var(--stop)]">
          {money(totals.grandTotal, cur)}
        </span>
      </span>
    </div>
  )
}
