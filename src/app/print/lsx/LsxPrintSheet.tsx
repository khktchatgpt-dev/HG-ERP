import { Fragment } from 'react'
import type { LsxSheetColumn, LsxTemplate } from '@/lib/lsx-template'
import type { LsxGroup, LsxLine } from '@/modules/dept/production/lsx-lines.repo'
import { fmtN, groupCell, isReady, lineCell, valueState } from '@/lib/lsx-sheet-cells'
import {
  catTienTo,
  gomTheoSp,
  gopO,
  tenNgan,
  tienToChung,
  type SpHead,
  type SpInfo,
} from '@/lib/lsx-gom-sp'
import {
  PrintLetterhead,
  PrintPage,
  PrintSignatures,
  PrintTitle,
  type PrintCompany,
} from '../PrintSheet'
import {
  DEFAULT_DOC_TEMPLATES,
  resolveSignatures,
  type DocTemplate,
} from '@/lib/doc-templates'

/**
 * Phiếu LỆNH SẢN XUẤT — bày ĐÚNG như file Excel của Sales (docs/lsx-redesign.md).
 *
 * Bảng dựng theo `template.columns`: mỗi khách một trật tự cột riêng, cột trống
 * vẫn in (file thật giữ cả cột Kính rỗng). Nhóm dòng theo đúng kiểu của từng file:
 *
 *   · `group_mode: 'columns'` (ROSCO) — STT/KHÁCH HÀNG/SỐ PO/THỜI GIAN GIAO
 *     HÀNG/GHI CHÚ nằm ở cột riêng, GỘP Ô suốt các dòng của nhóm (rowSpan),
 *     khép nhóm bằng dòng "Total Cube:". STT đếm theo NHÓM.
 *   · `group_mode: 'title_row'` (LAURA) — một dòng chữ tên bộ sưu tập ở cột thứ
 *     hai, STT đánh lại từ 1 trong mỗi nhóm.
 *   · `group_mode: 'none'` (MERXX/YOTRIO) — bảng phẳng, khép bằng dòng "Tổng".
 *
 * Thứ DUY NHẤT app thêm so với Excel: bản chỉnh sửa (revision > 1) tô vàng dòng
 * vừa đổi và gắn ▲ trước STT — Excel không nói được dòng nào đã sửa.
 */

export type LsxSheetHeader = {
  customer_name: string
  code: string
  issued_at: string | null
  received_date: string | null
  completed_at: string | null
  container_summary: string | null
  note: string | null
  revision: number
  revised_at: string | null
}

export type LsxSheetGroup = Pick<
  LsxGroup,
  'id' | 'title' | 'buyer_name' | 'po_no' | 'ship_date' | 'ship_label' | 'note'
> & { lines: LsxLine[] }

const fmtD = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB') : '')
// Mọi ô CĂN GIỮA cả hai chiều (chốt 05/08/2026) — bảng đã text-center sẵn.
const td = 'border border-black px-1 py-0.5 align-middle'

/** Hàng tiêu đề cột — nền VÀNG cho nổi khối tên trường (chốt 06/08/2026). */
const HEAD_ROW = 'bg-yellow-200 font-semibold print:bg-yellow-200'

/**
 * MÀU — lấy đúng chỗ Sales đang bôi trong file Excel, không tự bịa thêm:
 *   · đỏ ĐẬM: SỐ LƯỢNG · THỜI GIAN XUẤT · SỐ PO (cả 4 file đều bôi đỏ ba cột
 *     này — sai là hỏng lô hàng nên phải đọc thấy từ xa);
 *   · vàng  : nguyên khối BOM/BẢNG VẼ/MẪU (nay khối này không in nữa).
 * Khai ở `emphasis` của cột nên đổi ý chỉ sửa một chỗ. Giá trị ô + tín hiệu
 * theo GIÁ TRỊ (pending/missing/đủ mẫu) khai chung ở lsx-sheet-cells để phiếu
 * in và file Excel xuất ra giống nhau từng ô.
 */
const emphasisCls = (c: LsxSheetColumn, head: boolean) => {
  if (c.emphasis === 'red') return 'font-bold text-red-600'
  if (c.emphasis === 'yellow')
    return head
      ? 'bg-yellow-200 print:bg-yellow-200'
      : 'bg-yellow-100 print:bg-yellow-100'
  return ''
}

/** Hàng SP gốc khi gom theo SP — nền xám nhạt, chữ đậm. */
const SP_ROW = 'bg-gray-100 font-semibold print:bg-gray-100'

/** `head` = tiền tố chung của tên nước ngoài trong khối SP (Q4 16/12) — in trên hàng SP. */
type HangIn =
  | { kind: 'sp'; sp: SpHead; lines: LsxLine[]; head: string | null }
  | { kind: 'line'; l: LsxLine; li: number; inSp: boolean; head: string | null }

/**
 * Dòng của một nhóm → hàng in: SP có ≥ 2 dòng đứng dưới một hàng SP (lsx-gom-sp,
 * 15/12/2026). STT chỉ đếm dòng lệnh, không đếm hàng SP.
 */
function hangIn(lines: LsxLine[]): HangIn[] {
  const out: HangIn[] = []
  let li = 0
  for (const b of gomTheoSp(
    lines.map((l) => ({ ...l, product_code: l.product_code ?? '' })),
  )) {
    const head = b.sp ? tienToChung(b.lines.map((l) => l.name_foreign)) : null
    if (b.sp) out.push({ kind: 'sp', sp: b.sp, lines: b.lines, head })
    for (const l of b.lines) out.push({ kind: 'line', l, li: li++, inSp: !!b.sp, head })
  }
  return out
}

/**
 * GỘP Ô DỌC (16/12/2026, chủ dự án: "thông tin trùng lặp sao không gộp", duyệt Q1–Q3):
 *  · Q1 Mã SP — hàng SP + các chi tiết của nó thành MỘT ô;
 *  · Q2 Thời gian xuất — các hàng liền nhau cùng ngày trong một PO (hàng SP mang ngày
 *    chung của chi tiết, khác nhau thì để trống — tự ngắt khối);
 *  · Q3 quy cách (Sơn / Nệm / Mây…) — chi tiết liền nhau cùng chữ trong MỘT khối SP.
 * Trả kế hoạch theo chỉ số cột: `span[ri]` (0 = ô bị gộp, không vẽ).
 */
function keHoachGop(cols: LsxSheetColumn[], rows: HangIn[]): Map<number, number[]> {
  const plan = new Map<number, number[]>()
  cols.forEach((c, ci) => {
    const src = c.source
    const isCode = src.kind === 'line' && src.field === 'product_code'
    const isShip = src.kind === 'line' && src.field === 'ship'
    const isSpec = src.kind === 'spec'
    if (!isCode && !isShip && !isSpec) return
    const texts = rows.map((r) => {
      if (r.kind === 'line') return lineCell(c, r.l)
      if (isCode) return r.sp.code
      if (isShip) {
        const xs = r.lines.map((l) => lineCell(c, l))
        return xs.every((x) => x === xs[0]) ? xs[0] : ''
      }
      return ''
    })
    const moi = rows.map((r, i) => {
      if (isShip) return false
      if (r.kind === 'sp') return true
      if (!r.inSp) return true
      return isSpec && rows[i - 1]?.kind === 'sp'
    })
    plan.set(ci, gopO(texts, moi))
  })
  return plan
}

const readyCls = (l: LsxLine): string =>
  isReady(l) ? 'bg-green-100 print:bg-green-100' : ''

function valueCls(text: string, isCheck: boolean): string {
  const state = valueState(text, isCheck)
  if (state === 'pending')
    return 'bg-orange-100 font-semibold text-red-600 print:bg-orange-100'
  if (state === 'missing') return 'font-semibold text-red-600'
  return ''
}

export function LsxPrintSheet({
  company,
  header,
  template,
  groups,
  imageUrls,
  sps = {},
  watermark,
  tpl = DEFAULT_DOC_TEMPLATES.LSX,
}: {
  company: PrintCompany & Record<string, string | null>
  header: LsxSheetHeader
  template: LsxTemplate
  groups: LsxSheetGroup[]
  imageUrls: Map<string, string>
  /** Hồ sơ SP gốc theo mã HG cho hàng SP (ảnh + tên) — thiếu thì hàng SP chỉ có mã. */
  sps?: Record<string, SpInfo>
  /** vd "BẢN XEM TRƯỚC — LỆNH CHƯA PHÁT". null = bản chính thức. */
  watermark?: string | null
  /** Mẫu in của LSX (0164) — tiêu đề, quốc hiệu, các cột ký. */
  tpl?: DocTemplate
}) {
  // 06/08/2026: khối "Kiểm tra hồ sơ" (BOM/Bản vẽ/Mẫu/Showroom) KHÔNG in nữa —
  // nhường chỗ cho ảnh SP và các cột khác. Dữ liệu checks vẫn nhập ở màn soạn
  // (theo dõi nội bộ + nuôi ô xanh "đủ mẫu" trên Mã SP).
  const cols = template.columns.filter((c) => c.source.kind !== 'check')
  const lines = groups.flatMap((g) => g.lines)
  const totalQty = lines.reduce((s, l) => s + l.qty, 0)
  const isRevision = header.revision > 1
  const bands = cols.some((c) => c.band)
  const qtyIdx = cols.findIndex(
    (c) => c.source.kind === 'line' && c.source.field === 'qty',
  )
  const cubeIdx = cols.findIndex((c) => c.source.kind === 'total_cbm')

  return (
    <PrintPage maxWidth="max-w-[1400px]">
      {watermark && (
        <div className="mb-3 border-2 border-dashed border-red-500 bg-red-50 py-1.5 text-center text-sm font-bold tracking-widest text-red-600 uppercase">
          {watermark}
        </div>
      )}

      <PrintLetterhead
        company={company}
        date={new Date()}
        nationalHeading={tpl.national_heading}
      />
      <PrintTitle
        vi={tpl.title_vi}
        /* Dòng dưới tiêu đề của LSX là chỗ báo BẢN CHỈNH SỬA — thứ của chính tờ
           lệnh, không phải chữ cấu hình. Lệnh chưa sửa lần nào thì mới nhường
           chỗ cho dòng tiếng Anh trong mẫu (mặc định để trống). */
        en={
          isRevision
            ? `CHỈNH SỬA LẦN ${header.revision} — NGÀY ${fmtD(header.revised_at)}`
            : (tpl.title_en ?? undefined)
        }
      />

      <div className="mt-2 flex items-start justify-between gap-4 text-[12px]">
        <div>
          <div>
            Tên khách hàng: <b>{header.customer_name}</b>
          </div>
          <div>Ngày phát hành: {fmtD(header.issued_at)}</div>
          {header.received_date && <div>Ngày nhận đơn: {fmtD(header.received_date)}</div>}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[13px] font-bold">SỐ {header.code}</div>
          {header.container_summary && <div>Cont: {header.container_summary}</div>}
          {header.completed_at && <div>Hoàn thành: {fmtD(header.completed_at)}</div>}
        </div>
      </div>

      <p className="mt-2 text-[12px]">
        Phòng kế hoạch yêu cầu các tổ trưởng và các bộ phận liên quan thực hiện đơn hàng
        với các điều kiện sau:
      </p>

      <table className="mt-1 w-full border-collapse text-center text-[11px]">
        <thead className="print:table-header-group">
          {/* Tiêu đề hai tầng khi mẫu có cột gộp (YOTRIO). */}
          <tr className={HEAD_ROW}>
            {cols.map((c, i) => {
              if (!c.band) {
                return (
                  <td
                    key={i}
                    className={`${td} whitespace-pre-line ${emphasisCls(c, true)}`}
                    rowSpan={bands ? 2 : undefined}
                  >
                    {c.label}
                  </td>
                )
              }
              // Chỉ vẽ ô band ở cột ĐẦU của dải cùng band.
              if (i > 0 && cols[i - 1]?.band === c.band) return null
              const span = cols.filter((x) => x.band === c.band).length
              return (
                <td key={i} className={`${td} ${emphasisCls(c, true)}`} colSpan={span}>
                  {c.band}
                </td>
              )
            })}
          </tr>
          {bands && (
            <tr className={HEAD_ROW}>
              {cols
                .filter((c) => c.band)
                .map((c, i) => (
                  <td key={i} className={`${td} ${emphasisCls(c, true)}`}>
                    {c.label}
                  </td>
                ))}
            </tr>
          )}
        </thead>

        <tbody>
          {groups.map((g, gi) => {
            const gCbm = g.lines.reduce((s, l) => s + (l.cbm ?? 0) * l.qty, 0)
            // Cột nhóm gộp ô suốt các dòng + dòng "Total Cube" khép nhóm.
            const rows = hangIn(g.lines)
            const span = rows.length + (template.group_total ? 1 : 0)
            const plan = keHoachGop(cols, rows)
            /** rowSpan của ô (ci, ri) theo kế hoạch gộp; null = ô đã gộp lên trên, bỏ qua. */
            const gop = (ci: number, ri: number): number | undefined | null => {
              const n = plan.get(ci)?.[ri]
              if (n === undefined) return undefined
              if (n === 0) return null
              return n > 1 ? n : undefined
            }
            return (
              <Fragment key={g.id}>
                {template.group_mode === 'title_row' && g.title && (
                  <tr>
                    <td className={td} />
                    <td className={`${td} font-semibold`} colSpan={cols.length - 1}>
                      {g.title}
                    </td>
                  </tr>
                )}

                {rows.map((r, ri) => {
                  // Cột NHÓM (gồm cả STT khi đếm theo nhóm): chỉ vẽ ở hàng đầu,
                  // gộp ô xuống hết nhóm — y như merged cell của Excel.
                  const groupTd = (c: LsxSheetColumn, ci: number) => {
                    if (template.group_mode === 'columns') {
                      if (ri > 0) return null
                      return (
                        <td
                          key={ci}
                          className={`${td} ${emphasisCls(c, false)} whitespace-pre-wrap`}
                          rowSpan={span}
                        >
                          {c.source.kind === 'stt' ? gi + 1 : groupCell(c, g)}
                        </td>
                      )
                    }
                    return (
                      <td key={ci} className={`${td} ${emphasisCls(c, false)}`}>
                        {ri === 0 && c.source.kind === 'group' ? groupCell(c, g) : ''}
                      </td>
                    )
                  }
                  // STT đếm theo nhóm chỉ gộp ô ở kiểu 'columns' (ROSCO); kiểu khác
                  // STT vẫn là số dòng.
                  const isGroupCol = (c: LsxSheetColumn) =>
                    c.source.kind === 'group' ||
                    (template.group_mode === 'columns' &&
                      c.source.kind === 'stt' &&
                      template.stt_mode === 'group')

                  if (r.kind === 'sp') {
                    // Hàng SP gốc (gom theo SP, Q5): ảnh in MỘT lần ở đây.
                    const info = sps[r.sp.code]
                    const url = info?.image_file_id
                      ? imageUrls.get(info.image_file_id)
                      : undefined
                    const spLine = r
                    return (
                      <tr key={`sp-${r.sp.code}`} className={SP_ROW}>
                        {cols.map((c, ci) => {
                          if (isGroupCol(c)) return groupTd(c, ci)
                          const rs = gop(ci, ri)
                          if (rs === null) return null
                          if (c.source.kind === 'image')
                            return (
                              <td key={ci} className={td}>
                                {url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={url}
                                    alt={info?.name ?? r.sp.code}
                                    className="mx-auto h-24 w-28 max-w-none object-contain"
                                  />
                                ) : null}
                              </td>
                            )
                          const f = c.source.kind === 'line' ? c.source.field : null
                          const text =
                            f === 'product_code'
                              ? r.sp.code
                              : f === 'customer_item_code'
                                ? (r.sp.root ?? '')
                                : f === 'name_vi'
                                  ? (info?.name ?? '')
                                  : f === 'name_foreign'
                                    ? (spLine.head ?? '')
                                    : f === 'ship' && rs
                                      ? lineCell(c, spLine.lines[0])
                                      : f === 'unit'
                                        ? (r.sp.unit ?? '')
                                        : f === 'qty' && r.sp.qty !== null
                                          ? fmtN(r.sp.qty)
                                          : ''
                          return (
                            <td
                              key={ci}
                              rowSpan={rs}
                              className={`${td} whitespace-pre-wrap ${f === 'product_code' ? 'font-mono' : ''} ${rs ? emphasisCls(c, false) : ''} ${f === 'product_code' && rs && spLine.lines.every(isReady) ? readyCls(spLine.lines[0]) : ''}`}
                            >
                              {text}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  }

                  const { li, inSp } = r
                  const l = inSp
                    ? {
                        ...r.l,
                        name_vi: tenNgan(r.l.name_vi),
                        name_foreign: catTienTo(r.l.name_foreign, r.head),
                      }
                    : r.l
                  const changed = isRevision && l.changed_in_rev === header.revision
                  return (
                    <tr
                      key={l.id}
                      className={changed ? 'bg-sky-100 print:bg-sky-100' : undefined}
                    >
                      {cols.map((c, ci) => {
                        if (isGroupCol(c)) return groupTd(c, ci)
                        if (c.source.kind === 'stt') {
                          return (
                            <td key={ci} className={td}>
                              {changed && (
                                <span className="font-bold text-sky-700">▲ </span>
                              )}
                              {li + 1}
                            </td>
                          )
                        }
                        if (c.source.kind === 'image') {
                          // Trong khối SP ảnh đã in ở hàng SP — không lặp (Q5).
                          const url =
                            !inSp && l.image_file_id
                              ? imageUrls.get(l.image_file_id)
                              : undefined
                          return (
                            <td key={ci} className={td}>
                              {url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={url}
                                  alt={l.name_vi ?? l.product_code}
                                  className="mx-auto h-24 w-28 max-w-none object-contain"
                                />
                              ) : null}
                            </td>
                          )
                        }
                        const rs = gop(ci, ri)
                        if (rs === null) return null
                        const mono =
                          c.source.kind === 'line' &&
                          (c.source.field === 'product_code' ||
                            c.source.field === 'barcode')
                        const text = lineCell(c, l)
                        return (
                          <td
                            key={ci}
                            rowSpan={rs}
                            className={`${td} whitespace-pre-wrap ${
                              mono ? 'font-mono' : ''
                            } ${emphasisCls(c, false)} ${valueCls(
                              text,
                              c.source.kind === 'check',
                            )} ${
                              c.source.kind === 'line' &&
                              c.source.field === 'product_code'
                                ? readyCls(l)
                                : ''
                            }`}
                          >
                            {text}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}

                {/* "Total Cube:" — ROSCO khép mỗi PO bằng tổng khối. */}
                {template.group_total === 'cube' && (
                  <tr className="font-semibold">
                    {cols.map((c, ci) => {
                      const isGroupCol =
                        c.source.kind === 'group' ||
                        (c.source.kind === 'stt' && template.stt_mode === 'group')
                      if (isGroupCol && template.group_mode === 'columns') return null
                      if (ci === qtyIdx)
                        return (
                          <td key={ci} className={td}>
                            Total Cube:
                          </td>
                        )
                      if (ci === cubeIdx)
                        return (
                          <td key={ci} className={td}>
                            {fmtN(gCbm)}
                          </td>
                        )
                      return <td key={ci} className={td} />
                    })}
                  </tr>
                )}
              </Fragment>
            )
          })}

          {/* "Tổng" — LAURA/MERXX khép phiếu bằng tổng số lượng. */}
          {template.grand_total === 'qty' && (
            <tr className="font-bold">
              {cols.map((c, ci) => {
                if (ci === 1)
                  return (
                    <td key={ci} className={td}>
                      Tổng
                    </td>
                  )
                if (ci === qtyIdx)
                  return (
                    <td key={ci} className={td}>
                      {fmtN(totalQty)}
                    </td>
                  )
                return <td key={ci} className={td} />
              })}
            </tr>
          )}
        </tbody>
      </table>

      {header.note && (
        <div className="mt-2 text-[12px]">
          <b>Ghi chú lệnh:</b> <span className="whitespace-pre-wrap">{header.note}</span>
        </div>
      )}

      {template.notes_footer && (
        <div className="mt-3 text-[12px]">
          <div className="font-bold">MỘT SỐ LƯU Ý CHUNG:</div>
          <div className="whitespace-pre-wrap">{template.notes_footer}</div>
        </div>
      )}

      <div className="mt-3 text-[12px]">
        <div className="font-semibold">Nơi nhận:</div>
        <div>- Quản lý sản xuất</div>
        <div>- Các tổ trưởng, trưởng bộ phận</div>
        <div>- Kho vật tư, nguyên liệu</div>
      </div>

      <PrintSignatures cols={resolveSignatures(tpl.signatures, {})} />
    </PrintPage>
  )
}
