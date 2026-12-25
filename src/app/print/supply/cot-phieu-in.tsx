import { fmtMoney, packCount, poLineAmount, roundMoney } from '@/lib/po-line'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { giaGocText } from '@/lib/po-quy-vnd'
import {
  PO_PRICE_SUFFIX_TEMPLATES,
  poPrintFieldText,
  poPrintKeys,
  PO_PRINT_QTY_LABEL,
  poField,
  poPriceSuffix,
  poPriceUnitPerLine,
} from '@/lib/po-fields'
import { nhanIn, type FormCol } from '@/lib/po-form'
import type { PoPrintLine } from './PoPrintSheet'

/** BỘ CỘT của phiếu in đơn mua — tách khỏi PoPrintSheet 25/12/2026 (trần 800 dòng). */
export const fmt = (n: number | null | undefined) =>
  n == null ? '' : Number(n).toLocaleString('vi-VN')

export type Col = {
  /** Khoá cột — tra vị trí theo khoá vì tên cột người dùng đổi được (0333). */
  key?: string
  label: string
  /** Nội dung ô — trả '' cho ô trống, KHÔNG trả '0' (phiếu gửi NCC đọc rối). */
  cell: (l: PoPrintLine, i: number) => React.ReactNode
  align?: 'left' | 'right'
  /** Cột này là nơi in dòng tổng cộng ở cuối bảng. */
  isAmount?: boolean
}

const colStt: Col = { label: 'STT', cell: (_l, i) => i + 1 }
/*
 * NHÃN CỘT LẤY ĐÚNG CHỮ CỦA "FORM ĐẶT HÀNG MỚI".
 *
 * Đối chiếu 45 sheet đơn thật trong sổ Cung ứng: mọi sheet theo form mới đều gọi
 * cột này là "Tên sản phẩm / vật tư", và hai cột tiền luôn kèm đơn vị tiền trong
 * ngoặc — "Đơn giá (VND)", "Thành tiền (VND)". Trước đây phiếu app gọi "Tên vật
 * tư" / "Đơn giá" / "Thành tiền", lại thêm "Đơn giá / kg" riêng cho hai mẫu tính
 * theo khối lượng, nên năm mẫu in ra đọc như năm biểu mẫu khác nhau.
 *
 * Cột "Mã sản phẩm" (mã vật tư danh mục) và cột "LSX" ĐÃ BỎ khỏi bảng kê
 * (12/08/2026 — form mẫu mới): LSX + Đơn hàng nằm ở khung góc phải đầu phiếu,
 * mã nội bộ NCC không cần.
 */
const colName: Col = {
  label: 'Tên sản phẩm / vật tư',
  align: 'left',
  cell: (l) => l.material_name,
}
const colUnit: Col = { label: 'ĐVT', cell: (l) => l.material_unit }
const colNote: Col = { label: 'Ghi chú', cell: (l) => l.note ?? '', align: 'left' }
const amountCol = (currency: string): Col => ({
  label: `Thành tiền (${currency})`,
  align: 'right',
  isAmount: true,
  // Làm tròn theo TIỀN TỆ: VND về đồng, USD về cent — đơn gỗ chốt $700.21.
  cell: (l) =>
    l.unit_price != null ? fmtMoney(roundMoney(poLineAmount(l), currency), currency) : '',
})
const priceCol = (currency: string, unit: string | null): Col => ({
  // Giữ "/kg" trong ngoặc chứ không bỏ hẳn: mẫu nhôm và inox tính tiền bằng
  // (tổng kg × đơn giá), NCC phải thấy giá là giá theo kg mới đối chiếu được
  // báo giá của chính họ. Dạng ngoặc giữ cho nhãn cùng khuôn với các mẫu khác.
  label: unit ? `Đơn giá (${currency}/${unit})` : `Đơn giá (${currency})`,
  align: 'right',
  cell: (l) => (l.unit_price == null ? '' : fmtMoney(l.unit_price, currency)),
})

/**
 * Bộ cột của phiếu in theo MẪU ĐƠN — thứ tự và nhãn đọc từ `PO_PRINT_ORDER`
 * (`@/lib/po-fields`), chung một khai báo với form nhập. Bộ cột này là mẫu NCC
 * đang ký nên `po-fields.test.ts` khoá lại từng nhãn, đổi là test đỏ.
 *
 * Phiếu nhôm phải có kg/m + tổng kg thì NCC mới đối chiếu barem; phiếu phụ kiện
 * phải có SL đơn hàng + tồn kho thì kho NCC mới hiểu vì sao đặt con số đó.
 */
export function columnsFor(
  t: PoTemplate,
  currency: string,
  /** Giá trị đầu đơn lặp xuống từng dòng (khung chuẩn 08/2026). */
  ctx: {
    orderDate: Date
    expectedAt: string | null
    /** Mẫu tính theo kg mà có dòng giá theo ĐVT — xem `poPriceUnitPerLine`. */
    priceUnitOf?: ReturnType<typeof poPriceUnitPerLine>
    /** Dòng của đơn — cột khai báo trống ở mọi dòng thì không in (`poPrintKeys`). */
    lines: readonly PoPrintLine[]
    /** Tờ đã đổi sang VND: thêm cột đơn giá gốc trước cột đơn giá. */
    goc: { currency: string; tyGia: number } | null
    /** Bộ cột của mẫu gắn trên đơn (0333); trống = bộ cột gốc. */
    cot?: readonly FormCol[] | null
  },
): Col[] {
  const meta = poTemplateMeta(t)
  const dmy = (d: Date) => d.toLocaleDateString('vi-VN')
  const fixed: Record<string, Col> = {
    '@stt': colStt,
    // Mã vật tư danh mục — mẫu nào khai '@code' thì NCC đặt hàng theo mã (mây S.H.T).
    '@code': { label: 'Mã sản phẩm', cell: (l) => l.material_code },
    '@name': colName,
    '@unit': colUnit,
    '@orderdate': { label: 'Ngày đặt hàng', cell: () => dmy(ctx.orderDate) },
    '@delivery': {
      label: 'Thời gian giao hàng',
      cell: () => (ctx.expectedAt ? dmy(new Date(ctx.expectedAt)) : ''),
    },
    '@qty': {
      label: PO_PRINT_QTY_LABEL[t],
      align: 'right',
      /*
       * SL đặt + QUY ĐỔI ĐÓNG GÓI ngay dưới (0128). NCC bán theo bì/bó chứ
       * không theo con: in "13.596" trơ trọi thì họ phải tự chia rồi gọi lại
       * hỏi cho chắc. Chỉ hiện khi dòng có chụp đóng gói — đơn cũ không có thì
       * phiếu y như trước.
       */
      cell: (l) => {
        // Bản xem trước từ NHÁP có dòng chưa nhập SL (qty 0) — in trống chứ
        // không in "0" (quy tắc chung: ô trống trả '', phiếu NCC đọc rối).
        // Đơn đã lưu không đi qua nhánh này: schema chặn qty ≤ 0.
        if (!(l.qty_ordered > 0)) return ''
        const packs = packCount(l.qty_ordered, l.pack_size ?? null)
        if (packs == null || !l.pack_unit) return fmt(l.qty_ordered)
        return (
          <>
            {fmt(l.qty_ordered)}
            <div className="text-[10px] whitespace-nowrap">
              {Number.isInteger(packs) ? '=' : '≈'} {fmt(packs)} {l.pack_unit}
            </div>
          </>
        )
      },
    },
    '@price': PO_PRICE_SUFFIX_TEMPLATES.includes(t)
      ? {
          // Mẫu chốt CƠ SỞ TÍNH TIỀN từng dòng (bao bì/kính/xốp/gia công):
          // đơn giá in kèm /thùng, /m², /m³, /kg — NCC đối chiếu được báo giá.
          label: `Đơn giá (${currency})`,
          align: 'right',
          cell: (l) =>
            l.unit_price != null
              ? `${fmtMoney(l.unit_price, currency)}${poPriceSuffix(t, l.carton_basis, l.material_unit)}`
              : '',
        }
      : ctx.priceUnitOf
        ? {
            // Đơn trộn giá/kg với giá/cây: đơn vị rời nhãn cột, xuống từng ô.
            label: `Đơn giá (${currency})`,
            align: 'right',
            cell: (l) =>
              l.unit_price != null
                ? `${fmtMoney(l.unit_price, currency)}${ctx.priceUnitOf!(l)}`
                : '',
          }
        : priceCol(currency, meta.priceUnit),
    '@amount': amountCol(currency),
    '@note': colNote,
  }

  // Cột trắng ở mọi dòng không in (12/10/2026) — xem `poPrintKeys`.
  const goc = ctx.goc
  return poPrintKeys(t, ctx.lines, ctx.cot).flatMap((key): Col[] => {
    const hit = fixed[key] && {
      ...fixed[key],
      key,
      label: nhanIn(ctx.cot, key, fixed[key].label),
    }
    if (key === '@price' && goc)
      return [
        {
          key: '@gia-goc',
          label: nhanIn(ctx.cot, key, `Đơn giá (${goc.currency})`),
          align: 'right',
          cell: (l) => giaGocText(l.gia_goc, goc.currency),
        } satisfies Col,
        hit,
      ]
    if (hit) return [hit]
    const f = poField(t, key, ctx.cot)!
    return [
      {
        key,
        label: nhanIn(ctx.cot, key, f.printLabel ?? f.label),
        align: f.align === 'right' ? 'right' : 'left',
        cell: (l: PoPrintLine) => poPrintFieldText(f, l),
      },
    ]
  })
}
