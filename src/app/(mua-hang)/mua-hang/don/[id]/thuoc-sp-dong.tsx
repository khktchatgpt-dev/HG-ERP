'use client'

import { Td, Th } from '@/components/kit'
import type { Line } from '../_lib/po-line'
import { OChuNo } from './o-chu-no'
import type { DonCtx } from './useDonChungTu'

/**
 * CỘT "THUỘC SP" TRÊN LƯỚI DÒNG HÀNG (14/12/2026, bản vẽ KSMTZ7fhSnzuTyVyt818Uh,
 * Q1). Đơn bao bì một lệnh kê 40+ dòng cho chục SP; ghi tên SP ở đây thì phiếu in
 * và Excel gom dòng thành nhóm (`lib/po-nhom-sp`) khi đơn có ≥ 2 tên.
 *
 * Gõ nhanh: Enter ở ô TRỐNG chép tên SP của dòng trên (các dòng một SP đứng liền
 * nhau). Ghi vào `for_product` — cột có sẵn từ 0109.
 */
export const THUOC_SP_COL_WIDTH = 130

export function ThuocSpTh({ width = THUOC_SP_COL_WIDTH }: { width?: number }) {
  return <Th width={width}>Thuộc SP</Th>
}

export function ThuocSpTd({
  d,
  l,
  i,
  cu,
}: {
  d: DonCtx
  l: Line
  i: number
  /** Dòng của bản đang chạy khi sửa đơn đã duyệt. */
  cu?: Line
}) {
  const { editing, patch, lines } = d
  const tren = i > 0 ? (lines[i - 1].for_product ?? '') : ''
  const value = l.for_product ?? ''
  return (
    <Td>
      {cu && (cu.for_product ?? '') !== value && (
        <s className="bdh-cu">{cu.for_product || 'trống'}</s>
      )}
      {editing ? (
        <OChuNo
          label={`Thuộc SP dòng ${i + 1}`}
          value={value}
          placeholder={tren ? `↵ ${tren}` : 'Tên SP…'}
          maxLength={200}
          fillOnEnter={tren || undefined}
          minWidth={220}
          onCommit={(v) => patch(i, { for_product: v.trim().slice(0, 200) })}
        />
      ) : (
        <span className="block max-w-[160px] truncate" title={value || undefined}>
          {value}
        </span>
      )}
    </Td>
  )
}
