'use client'

import { NumInput, Td } from '@/components/kit'
import { HAI_GIA, haiGia, type Line } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import type { PoHeader } from '@/app/(mua-hang)/mua-hang/don/_lib/po-draft'
import { roundMoney } from '@/lib/po-line'
import { money } from './don-chung-tu.shared'

/**
 * GIÁ QUY ĐỔI VND CỦA ĐƠN NGOẠI TỆ (25/12/2026 — chủ dự án: vật tư giá USD có thêm
 * cột giá quy đổi, "giá để chị Nga nhập tính cho từng đơn").
 *
 * Người soạn gõ MỘT tỷ giá cho cả đơn; cột "Đơn giá VND" và tổng quy VND tính ra
 * từ đó. Tiền của đơn vẫn là ngoại tệ — số VND chỉ để đối chiếu, không lưu riêng.
 * Để trống thì lúc duyệt lấy tỷ giá của Kế toán như trước (0219).
 */
export const laNgoaiTe = (h: Pick<PoHeader, 'currency'>) => h.currency !== 'VND'

/** Tỷ giá của đơn, null khi đơn VND hoặc chưa nhập. */
export function tyGiaCua(h: Pick<PoHeader, 'currency' | 'fxRate'>): number | null {
  const r = Number(h.fxRate || 0)
  return laNgoaiTe(h) && r > 0 ? r : null
}

/** Đổi tiền tệ thì tỷ giá cũ hết nghĩa — 25.400 của USD không phải của EUR. */
export const doiTienTe = (h: PoHeader, currency: string): PoHeader =>
  currency === h.currency ? h : { ...h, currency, fxRate: '' }

/**
 * Đọc tỷ giá người dùng gõ. "25.400", "25,400" và "25400" đều là hai mươi lăm nghìn
 * tư — `toNum` chung hiểu dấu chấm là thập phân, ra 25,4 đ/USD.
 */
export function docTyGia(s: string): number | '' {
  const t = s.replace(/[\s₫đ]/g, '')
  const m = /^(\d{1,3}(?:[.,]\d{3})+|\d+)(?:[.,](\d{1,2}))?$/.exec(t)
  if (!m) return ''
  const n = Number(`${m[1].replace(/[.,]/g, '')}.${m[2] ?? 0}`)
  return n > 0 ? n : ''
}

export function TyGiaO({
  header,
  setHeader,
}: {
  header: PoHeader
  setHeader: (f: (h: PoHeader) => PoHeader) => void
}) {
  return (
    <NumInput
      aria-label="Tỷ giá của đơn"
      align="left"
      placeholder="chưa nhập"
      title={`1 ${header.currency} = bao nhiêu đồng, tính cho riêng đơn này. Để trống thì lúc Giám đốc duyệt lấy tỷ giá của Kế toán.`}
      value={header.fxRate ? Number(header.fxRate).toLocaleString('vi-VN') : ''}
      onCommit={(v) => {
        const n = docTyGia(v)
        // Gõ chữ không đọc được thì giữ số cũ; chỉ ô TRỐNG mới là bỏ tỷ giá.
        if (n !== '' || !v.trim()) setHeader((h) => ({ ...h, fxRate: n }))
      }}
      style={{ width: 96 }}
    />
  )
}

/** Ô "Đơn giá VND" của một dòng — giá theo ĐVT đặt × tỷ giá của đơn. */
export function GiaVndTd({ h, l }: { h: PoHeader; l: Line }) {
  if (!laNgoaiTe(h)) return null
  const gia = HAI_GIA[h.template]
    ? haiGia(h.template, l).donGia
    : l.price === ''
      ? null
      : Number(l.price)
  const r = tyGiaCua(h)
  return (
    <Td num>
      {gia == null || r == null ? (
        <span
          className="text-[var(--ink-3)]"
          title={r == null ? 'Nhập Tỷ giá ở đầu đơn để thấy giá VND' : undefined}
        >
          —
        </span>
      ) : (
        roundMoney(gia * r, 'VND').toLocaleString('vi-VN')
      )}
    </Td>
  )
}

/** Tổng quy VND ở chân đơn đang soạn. */
export function QuyVnd({ h, tong }: { h: PoHeader; tong: number }) {
  const r = tyGiaCua(h)
  if (r == null) return null
  return (
    <span className="text-[var(--ink-3)]">
      quy VND{' '}
      <span className="font-mono">{money(roundMoney(tong * r, 'VND'), 'VND')}</span>
    </span>
  )
}
