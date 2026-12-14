import { CanhBaoChuaChia, PhanTheoLenhIn } from './phan-theo-lenh-in'
import { nhomTheoSp } from '@/lib/po-nhom-sp'
import { chiaLenhDong, lenhChoPhieu } from '@/lib/po-lsx-split'
import {
  feeLast,
  fmtMoney,
  packCount,
  poLineAmount,
  poMoney,
  qtyTotals,
  tongM3Don,
  roundMoney,
} from '@/lib/po-line'
import { poPrintTitle, poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { poPdfName } from '@/lib/print-file-name'
import {
  PO_PRICE_SUFFIX_TEMPLATES,
  poPrintFieldText,
  poPrintKeys,
  PO_PRINT_QTY_LABEL,
  poField,
  poPriceSuffix,
  poPriceUnitPerLine,
} from '@/lib/po-fields'
import {
  PrintLetterhead,
  PrintMeta,
  PrintPage,
  PrintSignatures,
  PrintTerms,
  PrintTitle,
  type PrintCompany,
} from '../PrintSheet'
import {
  DEFAULT_DOC_TEMPLATES,
  resolveSignatures,
  type DocTemplate,
} from '@/lib/doc-templates'

/**
 * TỜ ĐƠN ĐẶT HÀNG — phần thân, THUẦN HIỂN THỊ, không đụng DB.
 *
 * Tách khỏi trang in để dùng được ở HAI chỗ:
 *   · `/print/supply/[id]` — đơn đã lưu, dữ liệu từ DB
 *   · nút "Xem trước phiếu in" trên form soạn đơn — dựng từ BẢN NHÁP đang gõ
 *
 * Một component cho cả hai là điều kiện để xem trước có giá trị: hai bản dựng
 * riêng thì bản xem trước sẽ trôi khỏi bản in thật, và người dùng tin vào thứ
 * không phải cái sẽ gửi NCC.
 */

/** Dòng hàng ở dạng phiếu in cần — khớp `PoLine` của repo, và dựng được từ nháp. */
export type PoPrintLine = {
  id: string
  /** Phần chia theo lệnh (0185) — chỉ đơn gộp mới dùng. */
  lsx_split?: { production_order_id: string; qty: number }[] | null
  material_code: string
  material_name: string
  material_unit: string
  qty_ordered: number
  unit_price: number | null
  price_basis: 'unit' | 'unit2'
  qty2: number | null
  /** 0182 — quy đổi giá tổng quát: in "17,5 Lít/Thùng" để NCC hiểu phép nhân. */
  unit2_per_unit?: number | null
  unit2?: string | null
  spec: string | null
  note: string | null
  /** THUỘC SP — đơn ≥ 2 tên SP thì bảng kê gom nhóm theo tên này. */
  for_product?: string | null
  material_grade: string | null
  dm_per_sp: number | null
  qty_demand: number | null
  qty_on_hand: number | null
  die_code: string | null
  weight_per_m: number | null
  bar_length_m: number | null
  dimension_text: string | null
  finish: string | null
  weight_per_unit: number | null
  /** 0139 — cột riêng thay hai ca mượn cột: gỗ m³/SP, mro bảo hành. */
  m3_per_unit: number | null
  warranty_text: string | null
  print_spec: string | null
  /** 0234 — 'phi' = dòng phí / dịch vụ (đứng cuối bảng, không vào "Tổng số …"). */
  line_kind?: string | null
  open_style: string | null
  pcs_per_ctn: number | null
  inner_l_mm: number | null
  inner_w_mm: number | null
  inner_h_mm: number | null
  area_m2: number | null
  /** Bao bì (0134): giá NCC chào theo m² + phí bản in — in để NCC đối chiếu. */
  price_per_m2?: number | null
  print_fee?: number | null
  carton_basis: 'ctn' | 'm2' | 'm3' | 'kg' | null
  /** Đóng gói mua chụp lúc lập đơn (0128) — in quy đổi dưới ô số lượng. */
  pack_size?: number | null
  pack_unit?: string | null
}

/** Đầu đơn ở dạng phiếu in cần. */
export type PoPrintHeader = {
  code: string
  template: PoTemplate
  currency: string
  vat_rate: number | null
  price_includes_vat: boolean
  discount_amount: number | null
  /** 0292 — chiết khấu %, trừ sau VAT, lý do (in dòng chiết khấu). */
  discount_percent?: number | null
  discount_after_vat?: boolean | null
  discount_note?: string | null
  contract_no: string | null
  expected_at: string | null
  note: string | null
  terms: string | null
  terms_quality: string | null
  terms_delivery_place: string | null
  terms_payment: string | null
  terms_invoice: string | null
  terms_lead_time: string | null
  signer_role: string | null
  lsx_code: string | null
  order_code: string | null
  /** Bộ lệnh (lệnh chính đầu) — ≥ 2 lệnh thì phiếu có cột "Chia lệnh". */
  lsx_set?: { id: string; code: string }[]
  /** "lần 2 · 26/09/2026" — đơn đã điều chỉnh sau khi gửi (0210); null = bản gốc. */
  revision_label?: string | null
  supplier_name: string
  created_at: string
  /** Tên người soạn đơn — in dưới nét ký cột "Người lập". */
  creator_name?: string | null
}

export type PoPrintSupplier = {
  name: string
  address?: string | null
  tax_no?: string | null
  phone?: string | null
  contact_name?: string | null
  contact_phone?: string | null
} | null

const fmt = (n: number | null | undefined) =>
  n == null ? '' : Number(n).toLocaleString('vi-VN')

type Col = {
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
function columnsFor(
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
  return poPrintKeys(t, ctx.lines).map((key) => {
    const hit = fixed[key]
    if (hit) return hit
    const f = poField(t, key)!
    return {
      label: f.printLabel ?? f.label,
      align: f.align === 'right' ? 'right' : 'left',
      cell: (l: PoPrintLine) => poPrintFieldText(f, l),
    } satisfies Col
  })
}

/**
 * In ĐƠN ĐẶT HÀNG gửi NCC — bộ cột, điều khoản và khối chữ ký ĐỔI THEO MẪU ĐƠN
 * (0106). Phòng Cung ứng dùng 5 mẫu khác nhau; in tất cả bằng một bảng chung thì
 * phiếu nhôm mất cột kg/m, phiếu bao bì mất quy cách lọt lòng, và NCC không đối
 * chiếu được với báo giá của chính họ.
 */

export function PoPrintSheet({
  company,
  tpl = DEFAULT_DOC_TEMPLATES.PO,
  po,
  supplier,
  lines: linesIn,
  exportHref,
  shipments,
}: {
  company: PrintCompany & { company_name?: string | null }
  /**
   * Mẫu in của loại PO (0164). Có mặc định vì ô "Xem trước phiếu in" trên form
   * soạn đơn là client component — không tự đọc DB được; trang in thật và trang
   * soạn đơn đều truyền bản từ server xuống.
   */
  tpl?: DocTemplate
  po: PoPrintHeader
  supplier: PoPrintSupplier
  lines: PoPrintLine[]
  /** Đơn ĐÃ LƯU truyền link tải .xlsx — bản xem trước từ nháp thì không có. */
  exportHref?: string
  /**
   * LỊCH GIAO theo đợt (0152, in từ 28/08): cam kết NCC đã chốt phải nằm TRÊN
   * TỜ GIẤY NCC ký — một dòng "Hẹn giao" không tả được "1.200 tấm chia 2 đợt".
   * Chỉ đợt còn sống; đơn chưa chốt đợt thì khối tự ẩn, phiếu y như cũ.
   */
  shipments?: {
    seq: number
    expected_date: string
    lines: { name: string; qty: number; unit: string; amount: number | null }[]
  }[]
}) {
  // Dòng phí / dịch vụ (0234) xuống cuối bảng — hàng hoá trước, khoản phí sau.
  // Đơn ghi "Thuộc SP" cho ≥ 2 SP thì dòng hàng GOM THEO SP (lib/po-nhom-sp,
  // bản vẽ KSMTZ7fhSnzuTyVyt818Uh): mỗi nhóm một dòng tiêu đề, STT vẫn liền.
  const phi = linesIn.filter((l) => l.line_kind === 'phi')
  const nhom = nhomTheoSp(linesIn.filter((l) => l.line_kind !== 'phi'))
  const lines = nhom ? [...nhom.flatMap((g) => g.dong), ...phi] : feeLast(linesIn)
  const template = po.template ?? 'simple'
  const title = poPrintTitle(template, tpl)
  const meta = poTemplateMeta(template)
  // Đầu phiếu (khối công ty, quốc hiệu, dòng ngày kèm địa danh) do `PrintSheet`
  // dựng — dùng chung với báo giá, lệnh SX và phiếu kho.
  const d = new Date(po.created_at)
  // LSX + Đơn hàng KHÔNG là cột bảng kê — chúng ở khung góc phải (PrintMeta).
  const cols = columnsFor(template, po.currency, {
    orderDate: d,
    expectedAt: po.expected_at,
    priceUnitOf: poPriceUnitPerLine(meta.priceUnit, lines),
    lines,
  })
  /*
    CỘT "CHIA LỆNH" — chỉ đơn gộp từ 2 lệnh (10/10/2026, user chọn): mỗi lệnh một
    dòng nhỏ trong ô, đứng ngay trước Ghi chú. NCC chia kiện / dán nhãn theo lệnh
    được; đơn một lệnh giữ nguyên mẫu. Đơn gộp CHƯA chia dòng nào cũng không có
    cột (14/12/2026, `lenhChoPhieu`) — in "lệnh chính: n" ở mọi dòng là sai.
  */
  const lsxDon = po.lsx_set ?? []
  const lsxSet = lenhChoPhieu(lsxDon, lines)
  if (lsxSet.length > 1) {
    const at = cols.findIndex((c) => c.label === 'Ghi chú')
    const col: Col = {
      label: 'Chia lệnh',
      cell: (l) => chiaLenhDong(l, lsxSet).map((t) => <div key={t} className="whitespace-nowrap">{t}</div>), // prettier-ignore
    }
    cols.splice(at < 0 ? cols.length : at, 0, col)
  }
  // Gom theo SP mà không dòng nào ghi chú: tên SP đã lên tiêu đề nhóm, cột
  // Ghi chú trắng trơn — bỏ (bản vẽ KSMTZ7fhSnzuTyVyt818Uh).
  if (nhom && lines.every((l) => !l.note?.trim())) {
    const at = cols.findIndex((c) => c.label === 'Ghi chú')
    if (at >= 0) cols.splice(at, 1)
  }
  const amountIdx = cols.findIndex((c) => c.isAmount)

  /*
   * DÒNG "TỔNG SỐ KG" — đơn ĐH chuẩn in tổng khối lượng ngay dưới bảng hàng.
   * Mẫu tính theo kg cộng cột tổng kg (một dòng); mẫu còn lại cộng SL đặt tách
   * theo từng ĐVT (`qtyTotals` — đơn trộn Con/Bộ/Mét ra nhiều dòng thay vì mất
   * hẳn dòng tổng như bản trước).
   */
  const kgBased = template === 'aluminium' || template === 'metal_kg'
  const totals = qtyTotals(kgBased, lines)
  // Ô nhận số tổng: cột "Tổng kg" với mẫu kg, cột số lượng với mẫu còn lại.
  // Tổng m³ cả đơn (xốp, gỗ): đứng thẳng cột "Tổng m³" — chỉ khi phiếu có cột đó.
  const m3TotalIdx = cols.findIndex((c) => c.label === 'Tổng m³')
  const m3Total = m3TotalIdx > 0 ? tongM3Don(lines) : null
  const qtyTotalIdx = kgBased
    ? cols.findIndex((c) => c.label === 'Tổng kg')
    : cols.findIndex((c) => c.label === PO_PRINT_QTY_LABEL[template])
  // Cùng thứ tự với phiếu thật: cộng tiền hàng → chiết khấu → thuế GTGT → tổng.
  // Phép tính là `poMoney` — CHUNG với form soạn và trang chi tiết, làm tròn
  // theo tiền tệ của đơn (VND về đồng, USD về cent).
  const rate = Number(po.vat_rate ?? 0)
  const {
    subtotal,
    discountAmount: discount,
    vatAmount,
    grandTotal,
  } = poMoney({
    subtotalRaw: lines.reduce((s, l) => s + poLineAmount(l), 0),
    discount: po.discount_amount,
    discountPercent: po.discount_percent,
    discountAfterVat: po.discount_after_vat,
    vatRate: po.vat_rate,
    priceIncludesVat: po.price_includes_vat,
    currency: po.currency,
  })
  // Dòng chiết khấu (0292): % ở ô tỉ lệ như VAT, lý do theo nhãn — như phiếu NCC
  // "Chiết khấu 3% tiền vỏ lon". Trừ SAU VAT thì đứng dưới dòng Cộng (tiền hàng + VAT).
  const ckNote = po.discount_note?.trim()
  const ckRow: [string, string | null, number, string] = [
    ckNote ? `Chiết khấu (${ckNote}):` : 'Chiết khấu:',
    po.discount_percent != null && discount > 0
      ? `${Number(po.discount_percent)}%`
      : null,
    discount,
    'ck',
  ]
  const vatRow: [string, string | null, number, string] = [
    'Thuế GTGT:',
    rate ? `${rate}%${po.price_includes_vat ? ' (đã gồm)' : ''}` : null,
    vatAmount,
    '',
  ]

  const terms: [string, string | null][] = [
    ['Tiêu chuẩn chất lượng', po.terms_quality],
    ['Địa điểm giao hàng', po.terms_delivery_place],
    ['Hình thức thanh toán', po.terms_payment],
    ['Chứng từ thanh toán', po.terms_invoice],
    ['Thời gian giao hàng', po.terms_lead_time],
  ]
  const hasTerms = terms.some(([, v]) => v)
  // Một dòng bảng kê — dùng chung cho bảng phẳng và bảng gom theo SP.
  const dongIn = (l: PoPrintLine, i: number) => (
    <tr key={l.id}>
      {cols.map((c) => (
        <td
          key={c.label}
          className={`border border-black px-1 ${
            c.align === 'left'
              ? 'text-left'
              : c.align === 'right'
                ? // Số / tiền KHÔNG bẻ dòng ("63.360/thùng" gãy đôi làm dòng
                  // cao gấp đôi, phiếu phải thu nhỏ thêm) — chữ đi cột Tên / Ghi chú.
                  'text-right whitespace-nowrap'
                : ''
          }`}
        >
          {c.cell(l, i)}
        </td>
      ))}
    </tr>
  )

  return (
    <PrintPage
      exportHref={exportHref}
      fitOnePage
      pdfName={
        exportHref ? poPdfName(po.code, supplier?.name ?? po.supplier_name) : undefined
      }
    >
      <CanhBaoChuaChia lines={lines} lsxSet={lsxDon} />
      <PrintLetterhead
        company={company}
        date={d}
        nationalHeading={tpl.national_heading}
      />
      <PrintTitle vi={title.vi} en={title.en ?? undefined} />

      <PrintMeta
        rows={[
          ['Kính gửi:', <b key="n">{supplier?.name ?? po.supplier_name}</b>],
          ['Địa chỉ:', supplier?.address],
          ['MST:', supplier?.tax_no],
          ['Điện thoại:', supplier?.phone],
          // NGƯỜI NHẬN đơn ở phía NCC (08/10/2026, phản hồi phòng Cung ứng): tên +
          // số của người liên hệ trong hồ sơ NCC — trước đây dòng "Người liên hệ"
          // lại in số tổng đài, NCC không biết đơn gửi cho ai.
          [
            'Người nhận:',
            [supplier?.contact_name, supplier?.contact_phone]
              .filter(Boolean)
              .join(' · ') || undefined,
          ],
        ]}
        refsBoxed
        refs={[
          ['Số ĐH :', <b key="c">{po.code}</b>],
          // Dòng "Điều chỉnh: lần N · ngày" BỎ 09/10/2026 (user chốt) — phiếu NCC chỉ
          // cần bản hiện hành; lịch sử điều chỉnh xem trên đơn.
          // Trong KHUNG chỉ giữ dòng có giá trị — ô "Theo HD số:" trống mà vẫn
          // đóng khung thì thành một ngăn rỗng vô nghĩa trên phiếu.
          ...(po.contract_no
            ? ([['Theo HD số:', po.contract_no]] as [string, string][])
            : []),
          // Mã lệnh IN ĐẬM như Số ĐH (02/10/2026, user chốt) — hai số NCC đối chiếu.
          ...(po.lsx_code ? ([['LSX', <b key="l">{po.lsx_code}</b>]] as [string, React.ReactNode][]) : []), // prettier-ignore
          // Dòng "Đơn hàng" BỎ 02/10/2026 (user chốt): đơn gộp cả lệnh nối 11 mã
          // "LAURA 01/26-27 g.…" — NCC không dùng tới, LSX đã đủ để đối chiếu.
        ]}
      />

      <p className="mt-2 text-[12px]">
        {company.company_name} cần đặt hàng sản phẩm sau:
      </p>

      {/* `print-color-adjust:exact`: nền vàng/chữ đỏ phải RA GIẤY — trình duyệt
          mặc định bỏ màu nền khi in, phiếu in ra sẽ trắng trơn khác bản mẫu. */}
      <table className="mt-1 w-full border-collapse border border-black text-center text-[11px] [print-color-adjust:exact]">
        <thead>
          {/* Hàng tiêu đề NỀN VÀNG, hai cột Đơn giá + Thời gian giao hàng CHỮ ĐỎ
              — đúng mẫu đơn ĐH chuẩn 08/2026 của phòng Cung ứng. */}
          <tr className="bg-yellow-200 font-semibold">
            {cols.map((c) => (
              <td
                key={c.label}
                className={`border border-black px-1 py-0.5 ${
                  c.label.startsWith('Đơn giá') || c.label === 'Thời gian giao hàng'
                    ? 'text-red-600'
                    : ''
                }`}
              >
                {c.label}
              </td>
            ))}
          </tr>
        </thead>
        {nhom?.map((g, gi) => {
          const dau = nhom.slice(0, gi).reduce((s, x) => s + x.dong.length, 0)
          const cong = g.dong.reduce(
            (s, l) =>
              s + (l.unit_price != null ? roundMoney(poLineAmount(l), po.currency) : 0),
            0,
          )
          return (
            // Nhóm không bị cắt ngang trang; tiêu đề nhóm không đứng một mình cuối trang.
            <tbody key={g.ten ?? '~'} className="break-inside-avoid">
              <tr className="break-after-avoid bg-gray-100">
                <td
                  colSpan={cols.length}
                  className="border border-black px-1.5 text-left"
                >
                  <span className="float-right">
                    {g.dong.length} dòng · cộng <b>{fmtMoney(cong, po.currency)}</b>
                  </span>
                  <b>
                    {gi + 1}. {g.ten ?? 'Khác'}
                  </b>
                  {g.slDonHang != null && (
                    <>
                      {' '}
                      · SL đơn hàng <b>{fmt(g.slDonHang)}</b>
                    </>
                  )}
                </td>
              </tr>
              {g.dong.map((l, li) => dongIn(l, dau + li))}
            </tbody>
          )
        })}
        <tbody>
          {(nhom ? phi : lines).map((l, i) =>
            dongIn(l, nhom ? lines.length - phi.length + i : i),
          )}

          {/*
            "TỔNG SỐ KG" đứng NGAY DƯỚI bảng hàng, trước khối tiền — đúng vị trí
            trên đơn ĐH chuẩn. Số nằm thẳng cột tổng kg (mẫu kg) / cột số lượng
            (mẫu còn lại); ĐVT lẫn lộn thì bỏ dòng, không cộng ra số rác.
          */}
          {qtyTotalIdx > 0 &&
            totals.map((t) => (
              <tr key={t.label} className="font-semibold">
                <td colSpan={qtyTotalIdx} className="border border-black px-2 text-right">
                  {t.label}
                </td>
                {/* Ô số tổng TÔ VÀNG như mẫu chuẩn — con số NCC phải soi đầu tiên. */}
                <td className="border border-black bg-yellow-200 px-1 text-right">
                  {fmt(t.value)}
                </td>
                <td
                  colSpan={cols.length - qtyTotalIdx - 1}
                  className="border border-black"
                />
              </tr>
            ))}

          {m3Total != null && (
            <tr className="font-semibold">
              <td colSpan={m3TotalIdx} className="border border-black px-2 text-right">
                Tổng m³
              </td>
              <td className="border border-black bg-yellow-200 px-1 text-right">
                {m3Total.toLocaleString('vi-VN', { maximumFractionDigits: 6 })}
              </td>
              <td
                colSpan={cols.length - m3TotalIdx - 1}
                className="border border-black"
              />
            </tr>
          )}

          {/*
            KHỐI TỔNG — bốn dòng, thứ tự và cách gọi tên đúng phiếu đang ký:
            Cộng tiền hàng → Chiết khấu → Thuế GTGT → TỔNG THANH TOÁN, nhãn có
            dấu hai chấm.

            Dòng CHIẾT KHẤU luôn in, kể cả bằng 0. Bản cũ chỉ in ở mẫu có chiết
            khấu nên khối tổng của năm mẫu cao thấp khác nhau — đúng thứ người
            dùng nhìn ra là "mấy mẫu in không đồng nhất". Phiếu thật in cả dòng 0.

            Tỉ lệ VAT nằm ở ô NGAY TRƯỚC cột thành tiền (cột đơn giá), không nhét
            vào nhãn — giống hệt ô `L19 = 0.1` trên phiếu Excel.
          */}
          {(
            [
              ['Cộng tiền hàng:', null, subtotal, 'font-semibold'],
              ...(po.discount_after_vat
                ? [
                    vatRow,
                    ['Cộng:', null, po.price_includes_vat ? subtotal : subtotal + vatAmount, 'font-semibold'], // prettier-ignore
                    ckRow,
                  ]
                : [ckRow, vatRow]),
              ['TỔNG THANH TOÁN:', null, grandTotal, 'font-bold'],
            ] as [string, string | null, number, string][]
          ).map(([label, rateText, value, cls]) => (
            <tr key={label} className={cls === 'ck' ? '' : cls}>
              {/* Nhãn dòng tổng in ĐẬM — cột nhãn và cột số nằm hai đầu tờ
                  giấy, nhãn nhạt thì mắt trượt mất hàng khi dò sang phải. */}
              <td
                colSpan={amountIdx - 1}
                className="border border-black px-2 text-right font-semibold"
              >
                {label}
              </td>
              <td className="border border-black px-1 text-right whitespace-nowrap">
                {rateText ?? ''}
              </td>
              {/* Số 0 in thành "-" như phiếu thật (Chiết khấu: - đ); riêng ô
                  TỔNG THANH TOÁN tô vàng — mẫu chuẩn làm nổi đúng một con số. */}
              <td
                className={`border border-black px-1 text-right ${
                  label === 'TỔNG THANH TOÁN:' ? 'bg-yellow-200' : ''
                }`}
              >
                {value === 0 && cls === 'ck' ? '-' : fmtMoney(value, po.currency)}
              </td>
              <td colSpan={cols.length - amountIdx - 1} className="border border-black" />
            </tr>
          ))}
        </tbody>
      </table>

      <PhanTheoLenhIn lines={lines} lsxSet={lsxSet} currency={po.currency} />

      {/* Tiêu chuẩn chất lượng IN TO + ĐẬM (21/10/2026, phòng Cung ứng): là điều
          khoản NCC hay bỏ qua nhất, chìm giữa năm dòng cùng cỡ 12px. */}
      <PrintTerms items={terms} emphasize={['Tiêu chuẩn chất lượng']} />

      <div className="mt-1 flex flex-col gap-0.5 text-[12px]">
        {/* Đơn không tính thuế (VAT 0) thì bỏ hẳn câu này — "CHƯA bao gồm thuế
            VAT 0%" đọc như lỗi; dòng "Thuế GTGT: 0" trong khối tổng đã đủ nói. */}
        {(po.vat_rate == null || Number(po.vat_rate) !== 0) && (
          <div>
            <b>
              Đơn giá trên {po.price_includes_vat ? 'ĐÃ bao gồm' : 'CHƯA bao gồm'} thuế
              VAT
              {po.vat_rate != null ? ` ${po.vat_rate}%` : ''}.
            </b>
          </div>
        )}
        {/* Có lịch đợt thì lịch là cam kết — dòng "Hẹn giao" đơn lẻ chỉ in khi
            KHÔNG có đợt, in cả hai là hai nguồn ngày trên một tờ giấy. */}
        {(!shipments || shipments.length === 0) && po.expected_at && (
          <div>
            Dự kiến giao hàng:{' '}
            <b>{new Date(po.expected_at).toLocaleDateString('vi-VN')}</b>
          </div>
        )}
        {shipments && shipments.length > 0 && (
          <div className="mt-1">
            <b>Lịch giao hàng ({shipments.length} đợt):</b>
            {/*
              MỖI DÒNG HÀNG MỘT HÀNG BẢNG, số lượng đứng CỘT RIÊNG (28/08 —
              user chốt). Bản trước nhồi "tên: SL đơn vị" vào một ô rồi nối
              bằng dấu chấm: NCC không dò được số theo cột, và cột số trên
              chứng từ phải thẳng hàng để cộng bằng mắt. Ô Đợt/Ngày gộp dọc
              (rowSpan) nên một chuyến vẫn đọc ra là một khối.
            */}
            <table className="mt-0.5 w-full border-collapse text-[11.5px] [print-color-adjust:exact]">
              <thead>
                {/* Cùng NỀN VÀNG với bảng hàng chính: hai bảng trên một tờ mà
                    tiêu đề khác kiểu thì bảng dưới đọc như phần ghi chú.
                    print-color-adjust để máy in không nuốt mất nền. */}
                <tr className="bg-yellow-200">
                  {[
                    ['Đợt', 'left'],
                    ['Ngày giao', 'left'],
                    ['Tên hàng', 'left'],
                    ['ĐVT', 'left'],
                    ['Số lượng', 'right'],
                    [`Tạm tính (${po.currency})`, 'right'],
                  ].map(([h, align]) => (
                    <th
                      key={h}
                      className={`border border-black px-1.5 py-0.5 font-bold ${align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shipments.flatMap((sh) =>
                  sh.lines.map((l, li) => (
                    <tr key={`${sh.seq}-${li}`}>
                      {li === 0 && (
                        <>
                          <td
                            rowSpan={sh.lines.length}
                            className="border border-black px-1.5 py-0.5 align-top"
                          >
                            {sh.seq}
                          </td>
                          <td
                            rowSpan={sh.lines.length}
                            className="border border-black px-1.5 py-0.5 align-top whitespace-nowrap"
                          >
                            {new Date(sh.expected_date).toLocaleDateString('vi-VN')}
                          </td>
                        </>
                      )}
                      <td className="border border-black px-1.5 py-0.5">{l.name}</td>
                      <td className="border border-black px-1.5 py-0.5">{l.unit}</td>
                      <td className="border border-black px-1.5 py-0.5 text-right">
                        {fmt(l.qty)}
                      </td>
                      <td className="border border-black px-1.5 py-0.5 text-right">
                        {/* Theo tiền tệ của đơn: USD giữ hai số lẻ (08/10/2026, phòng
                            Cung ứng: "các mục tạm tính thêm số thập phân"); VND nguyên. */}
                        {l.amount != null && l.amount > 0
                          ? fmtMoney(roundMoney(l.amount, po.currency), po.currency)
                          : ''}
                      </td>
                    </tr>
                  )),
                )}
              </tbody>
            </table>
            <div className="mt-0.5 text-[10.5px] italic">
              Tạm tính theo đơn giá trên đơn; thanh toán theo thực nhận từng đợt.
            </div>
          </div>
        )}
        {/* Cột `terms` cũ — đơn tạo trước 0106 chỉ có một dòng điều khoản gộp. */}
        {po.terms && !hasTerms && <div>{po.terms}</div>}
        {po.note && <div className="italic">{po.note}</div>}
        {/* Câu chốt lấy nguyên văn đơn ĐH chuẩn của phòng Cung ứng. */}
        <div className="italic">
          Đề nghị Quý Công ty fax lại xác nhận thông tin cho Công ty chúng tôi. Trân trọng
          cảm ơn!
        </div>
      </div>

      {/*
       * KHỐI CHỮ KÝ theo đơn ĐH chuẩn 08/2026: Xác nhận của NCC · người lập
       * (chức danh theo mẫu, sửa được trên form) · TÊN CÔNG TY (nơi GĐ ký, đóng
       * dấu) — thay cho "Đơn vị cung cấp / … / Giám đốc" cũ.
       */}
      <PrintSignatures
        cols={resolveSignatures(tpl.signatures, {
          company: company.company_name,
          // Chức danh người ký của CHÍNH đơn (sửa được trên form), không phải
          // một chuỗi cố định — mẫu chỉ giữ chỗ bằng {signer_role}.
          signer_role: po.signer_role ?? meta.signerRole,
          names: { creator: po.creator_name },
        })}
      />
    </PrintPage>
  )
}
