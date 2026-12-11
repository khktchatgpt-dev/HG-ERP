import {
  PrintLetterhead,
  PrintMeta,
  PrintPage,
  PrintSignatures,
  PrintTitle,
  type PrintCompany,
} from '@/app/print/PrintSheet'
import { resolveSignatures, type DocTemplate } from '@/lib/doc-templates'
import { nhapChoRefs, type NhapCho } from '@/lib/phieu-nhap-cho'
import { soTienBangChu } from '@/lib/so-tien-chu'
import type { GiaPhieuHien } from '@/lib/kho-gia-phieu'
import type { ChenhLech } from '@/lib/kho-doi-chieu'

/**
 * PHIẾU NHẬP (01-VT) / PHIẾU XUẤT (02-VT) — phần thân, THUẦN HIỂN THỊ.
 *
 * Tách khỏi `/print/warehouse/[id]` để dùng ở HAI chỗ (chủ dự án 16/09/2026:
 * "phải có tính năng cho xem phiếu in trước"):
 *   · trang in — phiếu đã ghi sổ, dữ liệu từ DB;
 *   · nút "Xem bản in" trên form nhập / xuất — dựng từ BẢN ĐANG GÕ, chưa số.
 *
 * Một component cho cả hai là điều kiện để xem trước có giá trị: hai bản dựng
 * riêng thì bản xem trước trôi khỏi bản in thật (cùng lý do với PoPrintSheet).
 */

export type WarehousePrintLine = {
  id: string
  material_code: string
  material_name: string
  material_unit: string
  /**
   * "Theo chứng từ": phiếu nhập theo đơn = CÒN PHẢI NHẬN lúc lập phiếu (07/12/2026,
   * `lib/kho-nhan-du` — trước là SL đặt cả dòng, sai với đơn nhiều đợt); null → in SL thực.
   */
  qty_doc: number | null
  /** Dòng sau của cùng dòng đơn: ô "Theo chứng từ" để trống (số đã ở dòng đầu, không cộng hai lần). */
  bo_qty_doc?: boolean
  /** Câu dưới tên vật tư — nay chỉ còn ở chính dòng dư giá 0: "Phần dư · NCC không tính tiền". */
  du_cau?: string | null
  qty: number
  /** Số theo đơn vị đã gõ khi khác ĐVT kho: "300 Con" (0316) — cột "Theo ĐV xuất". */
  theo_dv?: string | null
  qty_rejected?: number
  shelf_location?: string | null
  note?: string | null
}

export type WarehousePrintHeader = {
  kind: 'receipt' | 'issue'
  /** null = bản xem trước, chưa ghi sổ nên chưa có số. */
  code: string | null
  date: Date
  supplier_doc_no?: string | null
  counterparty?: string | null
  reason?: string | null
  note?: string | null
  creator_name?: string | null
  /**
   * Phiếu nhập: nhập cho NCC / đơn mua / lệnh SX / đợt giao nào (04/10/2026).
   * Trước đó bản in chỉ có người lập + vật tư — đọc phiếu không biết hàng về cho lệnh nào.
   */
  nhap_cho?: NhapCho | null
}

/**
 * Giá của phiếu (B1, 07/12/2026) — có thì bản in thêm cột Đơn giá / Thành tiền
 * theo mẫu 01-VT / 02-VT, tiền bằng chữ, câu nguồn giá; cột "Vị trí kệ" và "Ghi
 * chú" chỉ còn ở bản KHÔNG giá (A1). Số từ `lib/kho-gia-phieu` — sheet không tính.
 */
export type WarehousePrintGia = GiaPhieuHien

export function WarehouseDocPrintSheet({
  head,
  lines,
  company,
  tpl,
  gia = null,
  chenhLech = [],
}: {
  head: WarehousePrintHeader
  lines: WarehousePrintLine[]
  company: PrintCompany
  tpl: DocTemplate
  gia?: WarehousePrintGia | null
  /** Khối "Chênh lệch so với đơn" (11/12/2026, Q5) — rỗng thì không in. */
  chenhLech?: ChenhLech[]
}) {
  const isReceipt = head.kind === 'receipt'
  // Tiêu đề + mẫu số TT200 lấy từ mẫu chứng từ (0164); mặc định trong code là
  // đúng giá trị cũ nên không có bảng cấu hình vẫn in ra y hệt.
  const form = tpl.form_no ?? (isReceipt ? '01-VT' : '02-VT')
  const qtyDoc = (l: WarehousePrintLine) => l.qty_doc ?? l.qty + (l.qty_rejected ?? 0)
  const totalQty = lines.reduce((s, l) => s + l.qty, 0)
  /** Cột "Theo ĐV xuất" chỉ khi có dòng gõ theo đơn vị khác — phiếu thường giữ nguyên mẫu. */
  const coDv = lines.some((l) => l.theo_dv)
  const totalDoc = lines.reduce((s, l) => s + (l.bo_qty_doc ? 0 : qtyDoc(l)), 0)
  // Cộng số lượng CHỈ khi mọi dòng cùng ĐVT — 40 Cái + 1 Đôi không ra "41" (B1).
  const units = [...new Set(lines.map((l) => l.material_unit.trim()))]
  const motDvt = units.length === 1 && units[0] !== ''
  const fmt = (n: number) => n.toLocaleString('vi-VN')
  const fmtGia = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
  const c = 'border border-black px-1'

  return (
    <PrintPage orientation="portrait" maxWidth="max-w-3xl">
      {/* Phiếu kho theo Thông tư 200 nên chỗ quốc hiệu là "Mẫu số 01-VT/02-VT" —
          luật quy định, không thay bằng khối chung được. */}
      <PrintLetterhead
        company={company}
        date={head.date}
        nationalHeading={tpl.national_heading}
        formNo={{
          code: form,
          note: (
            <>
              Ban hành theo Thông tư số 200/2014/TT-BTC
              <br />
              ngày 22/12/2014 của Bộ Tài chính
            </>
          ),
        }}
      />
      <PrintTitle vi={tpl.title_vi} en={tpl.title_en ?? undefined} />
      <div className="mb-3 text-center text-[12px]">
        {head.code ? (
          <>
            Số: <b className="font-mono">{head.code}</b>
          </>
        ) : (
          <b>BẢN XEM TRƯỚC — chưa ghi sổ, số phiếu cấp khi ghi sổ</b>
        )}
      </div>

      <PrintMeta
        refsBoxed
        refs={isReceipt ? nhapChoRefs(head.nhap_cho) : undefined}
        rows={[
          ...(isReceipt && head.nhap_cho && head.nhap_cho.ncc.length > 0
            ? ([['— Nhà cung cấp:', head.nhap_cho.ncc.join('; ')]] as [string, string][])
            : []),
          ...(isReceipt
            ? ([
                ['— Số phiếu giao / hoá đơn NCC:', head.supplier_doc_no || '……………………………'],
              ] as [string, string][])
            : []),
          [
            `— Họ và tên người ${isReceipt ? 'giao' : 'nhận'}:`,
            head.counterparty || '……………………………',
          ],
          ...(isReceipt
            ? // Phiếu nhập THEO ĐƠN không có lý do (lý do là đơn mua) — không
              // thêm một dòng chấm chấm trống vào mẫu đã dùng 47 lần.
              head.reason
              ? ([['— Lý do nhập kho:', head.reason]] as [string, string][])
              : []
            : ([['— Lý do xuất kho:', head.reason || '……………………………']] as [
                string,
                string,
              ][])),
          [`— ${isReceipt ? 'Nhập tại kho' : 'Xuất tại kho'}:`, 'Kho chính'],
        ]}
      />

      {/* Mẫu in TT200 kẻ bảng đen trắng, không phải bảng kit. (Chú thích
          `eslint-disable` ở đây đã bỏ 18/09/2026: cả `src/app/print/**` được
          miễn luật giao diện, nên dòng tắt luật trỏ vào một luật không còn áp
          và tự nó thành lỗi.) */}
      <table className="w-full border-collapse border border-black text-center text-[12px]">
        <thead>
          <tr className="font-semibold">
            <td rowSpan={2} className="border border-black px-1">
              STT
            </td>
            <td rowSpan={2} className="border border-black px-2">
              Tên, nhãn hiệu, quy cách, phẩm chất vật tư
            </td>
            <td rowSpan={2} className="border border-black px-1">
              Mã hàng
            </td>
            <td rowSpan={2} className="border border-black px-1">
              ĐVT
            </td>
            <td colSpan={coDv ? 3 : 2} className="border border-black px-1">
              Số lượng
            </td>
            {gia ? (
              <>
                <td rowSpan={2} className={c}>
                  Đơn giá
                </td>
                <td rowSpan={2} className={c}>
                  Thành tiền
                </td>
              </>
            ) : (
              <>
                <td rowSpan={2} className={c}>
                  Vị trí kệ
                </td>
                <td rowSpan={2} className="border border-black px-2">
                  Ghi chú
                </td>
              </>
            )}
          </tr>
          <tr className="font-semibold">
            <td className="border border-black px-1">Theo chứng từ</td>
            <td className="border border-black px-1">
              {isReceipt ? 'Thực nhập' : 'Thực xuất'}
            </td>
            {coDv && (
              <td className="border border-black px-1">
                {isReceipt ? 'Theo ĐV nhập' : 'Theo ĐV xuất'}
              </td>
            )}
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.id}>
              <td className="border border-black px-1">{i + 1}</td>
              <td className="border border-black px-2 text-left">
                {l.material_name}
                {l.du_cau && <div className="text-[10.5px] italic">{l.du_cau}</div>}
              </td>
              <td className="border border-black px-1 font-mono text-[11px]">
                {l.material_code}
              </td>
              <td className="border border-black px-1">{l.material_unit}</td>
              <td className="border border-black px-1">
                {l.bo_qty_doc ? '' : qtyDoc(l).toLocaleString('vi-VN')}
              </td>
              <td className="border border-black px-1 font-semibold">
                {l.qty.toLocaleString('vi-VN', { maximumFractionDigits: 6 })}
              </td>
              {coDv && <td className="border border-black px-1">{l.theo_dv ?? ''}</td>}
              {gia ? (
                <>
                  <td className={`${c} text-right font-mono text-[11px]`}>
                    {gia.dong[l.id]?.don_gia != null
                      ? fmtGia(gia.dong[l.id].don_gia!)
                      : ''}
                  </td>
                  <td className={`${c} text-right font-mono text-[11px]`}>
                    {gia.dong[l.id]?.thanh_tien != null
                      ? fmt(gia.dong[l.id].thanh_tien!)
                      : ''}
                  </td>
                </>
              ) : (
                <>
                  <td className={c}>{l.shelf_location ?? ''}</td>
                  <td className="border border-black px-2 text-left text-[11px]">
                    {[
                      l.qty_rejected && l.qty_rejected > 0
                        ? `QC loại ${l.qty_rejected}`
                        : null,
                      l.note,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </td>
                </>
              )}
            </tr>
          ))}
          {lines.length === 0 && (
            <tr>
              <td
                colSpan={coDv ? 9 : 8}
                className="border border-black px-2 py-3 text-[11px] italic"
              >
                (chưa có dòng nào)
              </td>
            </tr>
          )}
          <tr className="font-bold">
            <td colSpan={3} className="border border-black px-2 text-right">
              Cộng:
            </td>
            <td className={c}>{motDvt ? units[0] : ''}</td>
            <td
              className={c}
              title={motDvt ? undefined : `Không cộng: ${units.join(', ')}`}
            >
              {motDvt ? fmt(totalDoc) : 'x'}
            </td>
            <td className={c}>{motDvt ? fmt(totalQty) : 'x'}</td>
            {coDv && <td className={c}>x</td>}
            <td className={c}>x</td>
            <td className={gia ? `${c} text-right font-mono text-[11px]` : c}>
              {gia ? fmt(gia.tong) : ''}
            </td>
          </tr>
        </tbody>
      </table>

      {gia && (
        <div className="mt-2 space-y-0.5 text-[12px]">
          {gia.thieu > 0 && (
            <div className="italic">
              Có {gia.thieu} dòng chưa có giá — tổng tiền KHÔNG gồm các dòng này.
            </div>
          )}
          <div>
            — Tổng số tiền (viết bằng chữ): <i>{soTienBangChu(gia.tong)}.</i>
          </div>
          <div>— Số chứng từ gốc kèm theo: {chungTuGoc(head) || '……………………………'}</div>
          <div className="text-[11px] italic">
            Đơn giá: {gia.nguon}
            {gia.tam_tinh && ' — sẽ cố định khi chốt sổ tháng'}
          </div>
        </div>
      )}

      {chenhLech.length > 0 && <KhoiChenhLech rows={chenhLech} coGia={gia != null} />}

      {head.note && <div className="mt-2 text-[12px]">— Ghi chú: {head.note}</div>}

      <PrintSignatures
        space="mt-8"
        cols={resolveSignatures(tpl.signatures, {
          names: {
            creator: head.creator_name ?? null,
            counterparty: head.counterparty ?? null,
          },
        })}
      />
    </PrintPage>
  )
}

/** "PO-2026-0257 · phiếu giao NCC 1234" — đơn mua + số phiếu NCC của phiếu nhập. */
function chungTuGoc(head: WarehousePrintHeader): string {
  if (head.kind !== 'receipt') return ''
  return [
    ...(head.nhap_cho?.don ?? []),
    head.supplier_doc_no ? `phiếu giao NCC ${head.supplier_doc_no}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/**
 * CHÊNH LỆCH SO VỚI ĐƠN (B2 11/12/2026, bản vẽ Vooh3uMGPUkzUAfX7mGJTV, Q5): mỗi
 * dòng đơn dư hoặc thiếu một hàng — người ký phiếu thấy ngay NCC giao dư bao
 * nhiêu, phần dư có tính tiền không, vì sao; còn thiếu bao nhiêu đang chờ giao.
 * Tiền phần dư chỉ in ở bản có giá.
 */
function KhoiChenhLech({ rows, coGia }: { rows: ChenhLech[]; coGia: boolean }) {
  const c = 'border border-black px-1'
  const so = (n: number) => (n > 0 ? n.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : '')
  return (
    <div className="mt-3 break-inside-avoid text-[12px]">
      <div className="mb-1 font-semibold">Chênh lệch so với đơn</div>
      <table className="w-full border-collapse text-center text-[11.5px]">
        <thead>
          <tr>
            <th className={c}>Mã hàng</th>
            <th className={c}>ĐVT</th>
            <th className={c}>Còn phải nhận</th>
            <th className={c}>Thực nhập</th>
            <th className={c}>Dư</th>
            <th className={c}>Thiếu (còn chờ)</th>
            <th className={c}>Phần dư</th>
            <th className={c}>Lý do</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${r.ma}-${i}`}>
              <td className={`${c} text-left font-mono whitespace-nowrap`}>{r.ma}</td>
              <td className={c}>{r.dvt}</td>
              <td className={`${c} text-right whitespace-nowrap`}>{so(r.con)}</td>
              <td className={`${c} text-right whitespace-nowrap`}>{so(r.nhan)}</td>
              <td className={`${c} text-right font-semibold whitespace-nowrap`}>{so(r.du)}</td>
              <td className={`${c} text-right`}>{so(r.thieu)}</td>
              <td className={`${c} text-left`}>
                {r.tinh_tien == null
                  ? ''
                  : r.tinh_tien
                    ? `Tính tiền${coGia && r.tien != null ? ` · ${Math.round(r.tien).toLocaleString('vi-VN')}` : ''}`
                    : 'Không tính tiền'}
              </td>
              <td className={`${c} text-left`}>
                {r.thieu > 0 ? 'Cung ứng quyết giao bù / chốt thiếu' : (r.ly_do ?? '')}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
