import { resolveSignatures, type DocTemplate } from '@/lib/doc-templates'
import { nhanLyDo } from '@/lib/pgt-nhan'
import { gopDong } from '@/lib/pgt-gop'
import type { PgtDetail } from '@/modules/dept/production/transfer-docs.service'
import {
  PrintLetterhead,
  PrintMeta,
  PrintPage,
  PrintSignatures,
  PrintTitle,
  printCell,
  printTable,
  type PrintCompany,
} from '../PrintSheet'

/**
 * TỜ PHIẾU GIAO TỔ — MỘT bản vẽ cho cả phiếu đã gửi (`/print/giao-to/[id]`) lẫn
 * bản XEM TRƯỚC lúc lập (`/print/giao-to/nhap`, 03/12/2026) — "dùng 1 loại"
 * như phiếu đặt hàng (10/10/2026). Dữ liệu luôn do server dựng cùng hình
 * `PgtDetail`; bản xem trước chỉ khác số phiếu "(cấp khi gửi)".
 *
 * A4 DỌC, ba chữ ký Tổ giao · Tổ nhận · Thống kê theo mẫu PGT (0164, sửa ở
 * /admin/doc-templates). In TRƯỚC lúc nhận thì cột "SL nhận" để trống cho tổ
 * ghi tay; in sau khi nhận thì in số đã xác nhận.
 */
export type GiaoToPrint = {
  p: PgtDetail
  company: PrintCompany & { company_name?: string | null }
  tpl: DocTemplate
}

const vnDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const so = (n: number) => n.toLocaleString('vi-VN')

export function GiaoToSheet(props: GiaoToPrint) {
  return (
    <PrintPage orientation="portrait" maxWidth="max-w-3xl" pdfName={props.p.doc_no}>
      <GiaoToBody {...props} />
    </PrintPage>
  )
}

/** Thân một tờ phiếu (không thanh nút) — `/print/giao-to/ngay` xếp nhiều tờ một lượt in. */
export function GiaoToBody({ p, company, tpl }: GiaoToPrint) {
  const daNhan = p.status === 'da_nhan'
  // Một dòng mỗi chi tiết / cụm — đợt xuất không in (03/12/2026).
  const lines = gopDong(p.lines)
  const motDv = new Set(lines.map((l) => l.unit)).size === 1
  const tongGiao = lines.reduce((a, l) => a + l.qty, 0)
  const tongNhan = lines.reduce((a, l) => a + (l.received_qty ?? 0), 0)
  // Tên dưới chữ ký theo THỨ TỰ cột của mẫu: tổ giao · tổ nhận · thống kê (người lập).
  const ten = [p.giver_name, p.receiver_name, p.created_by_name]
  const cols = resolveSignatures(tpl.signatures, {}).map((c, i) => ({
    ...c,
    name: ten[i] ?? null,
  }))

  return (
    <>
      {p.status === 'da_huy' && (
        <p className="mb-2 border border-black p-1 text-center font-bold">
          ĐÃ HUỶ — {p.cancel_reason}
        </p>
      )}
      <PrintLetterhead
        company={company}
        date={new Date(`${p.entry_date}T00:00:00`)}
        nationalHeading={tpl.national_heading}
      />
      <PrintTitle vi={tpl.title_vi} en={tpl.title_en ?? undefined} />
      <PrintMeta
        rows={[
          ['Lệnh sản xuất:', p.lsx.code],
          [
            'Khách hàng:',
            `${p.lsx.customer_name || '—'}${p.lsx.ship_date ? ` · xuất ${vnDate(p.lsx.ship_date)}` : ''}`,
          ],
          ['Tổ giao:', `${p.from.team} (${p.from.stage_label})`],
          ['Tổ nhận:', `${p.to.team} (${p.to.stage_label})`],
          ['Người giao:', p.giver_name ?? ''],
          ['Người nhận:', p.receiver_name ?? ''],
          ['Ghi chú:', p.note ?? ''],
        ]}
        refs={[
          ['Số:', p.doc_no],
          ['Ngày giao:', vnDate(p.entry_date)],
          ...(p.reverses
            ? ([['Đảo của:', p.reverses.doc_no]] as [string, string][])
            : []),
        ]}
        refsBoxed
      />

      <table className={`${printTable} mt-3 text-[11.5px]`}>
        <thead>
          <tr>
            <th className={`${printCell} w-7`}>TT</th>
            <th className={`${printCell} w-20`}>Mã SP</th>
            <th className={`${printCell} text-left`}>Cụm</th>
            <th className={`${printCell} text-left`}>Chi tiết</th>
            <th className={`${printCell} text-left`}>Quy cách</th>
            <th className={`${printCell} w-10`}>ĐVT</th>
            <th className={`${printCell} w-16`}>SL giao</th>
            <th className={`${printCell} w-16`}>SL nhận</th>
            <th className={`${printCell} text-left`}>Ghi chú</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const chenh = daNhan && l.received_qty != null && l.received_qty !== l.qty
            return (
              <tr key={l.id}>
                <td className={printCell}>{i + 1}</td>
                <td className={printCell}>{l.product_code}</td>
                <td className={`${printCell} text-left`}>{l.cluster ?? ''}</td>
                <td className={`${printCell} text-left`}>
                  {/* Dòng là cả cụm thì không lặp tên cụm ở cột Chi tiết. */}
                  {l.name !== l.cluster ? l.name : ''}
                </td>
                <td className={`${printCell} text-left`}>{l.spec ?? ''}</td>
                <td className={printCell}>{l.unit}</td>
                <td className={`${printCell} text-right`}>{so(l.qty)}</td>
                <td className={`${printCell} text-right`}>
                  {daNhan ? so(l.received_qty ?? 0) : ''}
                </td>
                <td className={`${printCell} text-left`}>
                  {[
                    daNhan && l.defect_qty > 0
                      ? `lỗi ${so(l.defect_qty)}${l.defect_reason ? ` (${nhanLyDo(l.defect_reason)})` : ''}`
                      : null,
                    chenh || l.defect_qty > 0 ? l.diff_reason : null,
                    l.note,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </td>
              </tr>
            )
          })}
          <tr className="font-bold">
            <td className={`${printCell} text-right`} colSpan={6}>
              Cộng {lines.length} dòng{motDv ? ` (${lines[0]?.unit ?? ''})` : ''}
            </td>
            <td className={`${printCell} text-right`}>{motDv ? so(tongGiao) : ''}</td>
            <td className={`${printCell} text-right`}>
              {motDv && daNhan ? so(tongNhan) : ''}
            </td>
            <td className={printCell} />
          </tr>
        </tbody>
      </table>
      {!motDv && (
        <p className="mt-1 text-[11px] italic">
          Phiếu có cả chi tiết và cụm — không cộng dọc khác đơn vị.
        </p>
      )}

      <PrintSignatures cols={cols} />
      <p className="mt-6 text-[10px] text-neutral-500">
        In từ HG-ERP · {p.created_by_name ?? ''} lập lúc{' '}
        {new Date(p.created_at).toLocaleString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
        })}
      </p>
    </>
  )
}
