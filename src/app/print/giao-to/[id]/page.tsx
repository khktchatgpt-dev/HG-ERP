import { notFound, redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { resolveSignatures } from '@/lib/doc-templates'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import {
  PrintLetterhead,
  PrintMeta,
  PrintPage,
  PrintSignatures,
  PrintTitle,
  printCell,
  printTable,
} from '../../PrintSheet'

/**
 * PHIẾU GIAO TỔ (PGT) — tờ giấy đi theo hàng từ tổ này sang tổ kia (B2, bản vẽ
 * https://claude.ai/artifact/C3CFrTWYecbksn1AP3WNSV mục D, duyệt Q5 02/12/2026).
 *
 * A4 DỌC, ba chữ ký Tổ giao · Tổ nhận · Thống kê theo mẫu PGT (0164, sửa ở
 * /admin/doc-templates). Đọc cùng `transferDocsService.detail` với trang chi tiết
 * — giấy và màn ra một số. In TRƯỚC lúc nhận thì cột "SL nhận" để trống cho tổ
 * ghi tay; in sau khi nhận thì in số đã xác nhận.
 */
const vnDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const so = (n: number) => n.toLocaleString('vi-VN')

export default async function GiaoToPrintPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const { id } = await params
  const [p, company, tpl] = await Promise.all([
    transferDocsService.detail(user, id),
    settingsService.getAll(),
    docTemplatesService.get('PGT'),
  ])
  if (!p) notFound()

  const daNhan = p.status === 'da_nhan'
  const motDv = new Set(p.lines.map((l) => l.unit)).size === 1
  const tongGiao = p.lines.reduce((a, l) => a + l.qty, 0)
  const tongNhan = p.lines.reduce((a, l) => a + (l.received_qty ?? 0), 0)
  // Tên dưới chữ ký theo THỨ TỰ cột của mẫu: tổ giao · tổ nhận · thống kê (người lập).
  const ten = [p.giver_name, p.receiver_name, p.created_by_name]
  const cols = resolveSignatures(tpl.signatures, {}).map((c, i) => ({
    ...c,
    name: ten[i] ?? null,
  }))

  return (
    <PrintPage orientation="portrait" maxWidth="max-w-3xl" pdfName={p.doc_no}>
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
          {p.lines.map((l, i) => {
            const chenh = daNhan && l.received_qty != null && l.received_qty !== l.qty
            return (
              <tr key={l.id}>
                <td className={printCell}>{i + 1}</td>
                <td className={printCell}>{l.product_code}</td>
                <td className={`${printCell} text-left`}>{l.cluster ?? ''}</td>
                <td className={`${printCell} text-left`}>{l.name}</td>
                <td className={`${printCell} text-left`}>{l.spec ?? ''}</td>
                <td className={printCell}>{l.unit}</td>
                <td className={`${printCell} text-right`}>{so(l.qty)}</td>
                <td className={`${printCell} text-right`}>
                  {daNhan ? so(l.received_qty ?? 0) : ''}
                </td>
                <td className={`${printCell} text-left`}>
                  {[l.dot, chenh ? l.diff_reason : null, l.note]
                    .filter(Boolean)
                    .join(' · ')}
                </td>
              </tr>
            )
          })}
          <tr className="font-bold">
            <td className={`${printCell} text-right`} colSpan={6}>
              Cộng {p.lines.length} dòng{motDv ? ` (${p.lines[0]?.unit ?? ''})` : ''}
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
    </PrintPage>
  )
}
