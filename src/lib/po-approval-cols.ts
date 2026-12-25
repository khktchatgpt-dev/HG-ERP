import {
  PO_PRINT_ORDER,
  poField,
  poPrintFieldText,
  type PoPrintTextLine,
} from './po-fields'
import { nhanIn, type FormCol } from './po-form'
import { isPoTemplate } from './po-template'

/**
 * BỘ CỘT LƯỚI DÒNG HÀNG Ở MÀN KÝ ĐƠN MUA — theo đúng phiếu in gửi NCC.
 *
 * 07/10/2026 — chủ dự án: màn duyệt "không hiển đủ thông tin các dòng hàng".
 * Đo: lưới ký có 7 cột cố định, trong khi 266/528 dòng có Vật liệu / SL đơn
 * hàng, 329 dòng có ghi chú — Giám đốc ký mà không thấy thứ NCC sẽ nhận.
 *
 * Đọc chung `PO_PRINT_ORDER` + `poFieldText` với phiếu in, khác ba chỗ:
 *  · cột khai báo TRỐNG Ở MỌI DÒNG thì bỏ — màn ký hẹp hơn tờ A4 ngang;
 *  · `@note` không làm cột: ghi chú nằm dưới tên vật tư, cột cuối bên phải
 *    là thứ đầu tiên bị đẩy ra ngoài mép khi màn hẹp (user duyệt 07/10);
 *  · `@stt` do lưới tự vẽ; "Giá lần trước" do màn ký tự chèn sau `@price`.
 */

export type ApprovalColLine = PoPrintTextLine

export type ApprovalCol =
  | { kind: 'fixed'; key: '@name' | '@unit' | '@qty' | '@price' | '@amount' }
  | {
      kind: 'field'
      key: string
      label: string
      /** Trường DB của dòng mà cột đọc — để biết quy cách đã có cột riêng chưa. */
      field: string | null
      right: boolean
      /** Cột hệ thống tự tính từ qty2 (Tổng kg / m² / m³). */
      calc: boolean
      text: (l: ApprovalColLine) => string
    }

const FIXED = new Set(['@name', '@unit', '@qty', '@price', '@amount'])

export function approvalLineCols(
  template: string | null | undefined,
  lines: ApprovalColLine[],
  /** Bộ cột của mẫu gắn trên đơn (0333); trống = bộ cột gốc. */
  cot?: readonly FormCol[] | null,
): ApprovalCol[] {
  const t = isPoTemplate(template) ? template : 'simple'
  const out: ApprovalCol[] = []
  for (const key of cot?.map((c) => c.key) ?? PO_PRINT_ORDER[t]) {
    if (key.startsWith('@')) {
      if (FIXED.has(key)) out.push({ kind: 'fixed', key: key as never })
      continue
    }
    const f = poField(t, key, cot)
    if (!f) continue
    // Chữ đọc CHUNG phiếu in (`poPrintFieldText`) — cột trắng mọi dòng thì bỏ, như `poPrintKeys`.
    const text = (l: ApprovalColLine) => poPrintFieldText(f, l)
    if (!lines.some((l) => text(l) !== '')) continue
    out.push({
      kind: 'field',
      key,
      label: nhanIn(cot, key, f.printLabel ?? f.label),
      field: f.field ?? null,
      right:
        f.align === 'right' ||
        f.kind === 'number' ||
        f.kind === 'area' ||
        f.kind === 'calc' ||
        f.kind === 'm3sheet',
      calc: f.kind === 'calc',
      text,
    })
  }
  return out
}
