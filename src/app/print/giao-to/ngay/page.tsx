import { redirect } from 'next/navigation'
import { authService } from '@/modules/core/auth/auth.service'
import { settingsService } from '@/modules/core/settings/settings.service'
import { docTemplatesService } from '@/modules/core/doc-templates/doc-templates.service'
import { transferDocsService } from '@/modules/dept/production/transfer-docs.service'
import { PrintPage } from '../../PrintSheet'
import { GiaoToBody } from '../GiaoToSheet'
import { vnTodayIso } from '@/lib/local-date'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const UUID = /^[0-9a-f-]{36}$/i
const vnDate = (iso: string) => iso.split('-').reverse().join('/')

/**
 * IN PHIẾU GIAO TỔ CẢ NGÀY (B2, Q5 bản vẽ KjjNMh9pwVjAxHbD72gsPP, 03/12/2026):
 * mọi phiếu lập trong ngày `?d=` (mặc định hôm nay), lọc `?to=<tổ>` (giao hoặc
 * nhận). `?lsx=<id>` thay vào đó: MỌI phiếu của lệnh (trừ huỷ), bất kể ngày —
 * nút "In mọi phiếu của lệnh" ở trang giao nhận của lệnh. Mỗi phiếu một tờ — CÙNG bản vẽ `GiaoToBody` với trang in từng phiếu.
 */
export default async function GiaoToNgayPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string; to?: string; lsx?: string }>
}) {
  const user = await authService.currentUser()
  if (!user) redirect('/login')
  const sp = await searchParams
  const today = vnTodayIso()
  const ngay = sp.d && ISO.test(sp.d) ? sp.d : today
  const lsx = sp.lsx && UUID.test(sp.lsx) ? sp.lsx : null
  const [ps, company, tpl] = await Promise.all([
    lsx
      ? transferDocsService.phieuCuaLenh(user, lsx)
      : transferDocsService.phieuTrongNgay(user, ngay, sp.to || null),
    settingsService.getAll(),
    docTemplatesService.get('PGT'),
  ])
  return (
    <PrintPage
      orientation="portrait"
      maxWidth="max-w-3xl"
      pdfName={`PGT-${lsx ? (ps[0]?.lsx.code ?? 'lenh').replace(/[^\w-]+/g, '-') : ngay}${ps.length ? `-${ps.length}-phieu` : ''}`}
    >
      {ps.length === 0 && (
        <p className="py-10 text-center">
          {lsx
            ? 'Lệnh này chưa có phiếu giao tổ nào (trừ đã huỷ)'
            : `Không có phiếu giao tổ nào lập ngày ${vnDate(ngay)}${sp.to ? ' của tổ đang chọn' : ''}`}{' '}
          — lập phiếu ở Giao nhận rồi in lại.
        </p>
      )}
      {ps.map((p, i) => (
        <div
          key={p.id}
          style={i > 0 ? { breakBefore: 'page', paddingTop: 0 } : undefined}
        >
          <GiaoToBody p={p} company={company} tpl={tpl} />
        </div>
      ))}
    </PrintPage>
  )
}
