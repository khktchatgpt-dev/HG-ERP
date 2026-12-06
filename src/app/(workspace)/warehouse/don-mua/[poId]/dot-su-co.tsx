'use client'

import { ngay, TU_CHOI_NHAN } from '@/lib/kho-hang-ve'
import { ISSUE_KIND_LABEL, type IssueKind } from '@/lib/po-tracking'
import { todayVn } from '@/lib/date-vn'
import { Rong } from '../../_erp/khung'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { so } from './don-mua.shared'

const TRANG_THAI_DOT: Record<string, { label: string; cls: string }> = {
  planned: { label: 'chưa tới', cls: 'kh-tag' },
  arrived: { label: 'NCC báo đã tới', cls: 'kh-tag warn' },
  received: { label: 'đã nhận', cls: 'kh-tag done' },
}

/** Tab ĐỢT GIAO (tách khỏi DonMuaScreen B2 07/12/2026, nội dung giữ nguyên). */
export function DotGiao({
  data,
  today,
  xongDot,
}: {
  data: HangCuaDonData
  today: string
  xongDot: (s: HangCuaDonData['shipments'][number]) => boolean
}) {
  const { po, shipments, lines } = data
  const lineById = new Map(lines.map((l) => [l.id, l]))
  return shipments.length === 0 ? (
    <Rong
      tieuDe="Đơn chưa chia đợt giao"
      lyDo="NCC giao theo hẹn về của đơn. Chia đợt là việc của Cung ứng."
    />
  ) : (
    <div className="kh-grid">
      <table className="kh-tb" aria-label={`Đợt giao của ${po.code}`}>
        <colgroup>
          <col style={{ width: 80 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 190 }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th>Đợt</th>
            <th className="r">Hẹn</th>
            <th>Tình trạng</th>
            <th>Chở</th>
          </tr>
        </thead>
        <tbody>
          {shipments.map((s) => {
            const xong = (s.status === 'planned' || s.status === 'arrived') && xongDot(s)
            const tt = TRANG_THAI_DOT[s.status] ?? {
              label: s.status,
              cls: 'kh-tag',
            }
            const ma = s.lines
              .map((l) => lineById.get(l.po_line_id))
              .filter((l): l is NonNullable<typeof l> => !!l)
            return (
              <tr key={s.id}>
                <td className="kh-num">Đợt {s.seq}</td>
                <td className="r kh-num">{ngay(s.date, today)}</td>
                <td>
                  {xong ? (
                    <span className="kh-tag done">đã nhập đủ trước hạn</span>
                  ) : (
                    <span className={tt.cls}>{tt.label}</span>
                  )}
                </td>
                <td title={ma.map((l) => l.code ?? l.name).join(', ')}>
                  {ma.length === 1
                    ? `${ma[0].code ?? ma[0].name} · ${so(s.lines[0].qty)} ${ma[0].unit}`
                    : `${s.lines.length} dòng`}
                  {s.note && <span className="kh-mut"> · {s.note}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
              {shipments.length} đợt · Cung ứng hẹn với NCC
              {po.assignee_name ? ` (${po.assignee_name})` : ''}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

/** Tab SỰ CỐ (tách khỏi DonMuaScreen B2 07/12/2026, nội dung giữ nguyên). */
export function SuCo({ data, today }: { data: HangCuaDonData; today: string }) {
  const { po, issues } = data
  const suCoMo = issues.filter((i) => i.status === 'mo').length
  return issues.length === 0 ? (
    <Rong
      tieuDe="Chưa có sự cố giao hàng nào"
      lyDo="Hàng tới sai, hỏng, thiếu — hoặc không nhận lô — thì bấm Báo sự cố: người đặt bên Cung ứng nhận thông báo."
    />
  ) : (
    <div className="kh-grid">
      <table className="kh-tb" aria-label={`Sự cố của ${po.code}`}>
        <colgroup>
          <col style={{ width: 80 }} />
          <col style={{ width: 130 }} />
          <col />
          <col style={{ width: 150 }} />
          <col style={{ width: 100 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="r">Ngày</th>
            <th>Loại</th>
            <th>Mô tả</th>
            <th>Người báo</th>
            <th>Tình trạng</th>
          </tr>
        </thead>
        <tbody>
          {issues.map((i) => {
            const tuChoi = i.description.startsWith(TU_CHOI_NHAN)
            const moTa = tuChoi
              ? i.description.slice(TU_CHOI_NHAN.length).trim()
              : i.description
            return (
              <tr key={i.id}>
                <td className="r kh-num">
                  {ngay(todayVn(new Date(i.created_at)), today)}
                </td>
                <td>{ISSUE_KIND_LABEL[i.kind as IssueKind] ?? i.kind}</td>
                <td
                  title={[i.description, i.resolution && `Cách xử lý: ${i.resolution}`]
                    .filter(Boolean)
                    .join(' — ')}
                >
                  {tuChoi && <span className="kh-tag warn">từ chối nhận</span>}
                  {i.qty != null ? `${so(i.qty)} · ` : ''}
                  {moTa}
                </td>
                <td className="kh-mut">{i.created_by_name ?? '—'}</td>
                <td>
                  {i.status === 'mo' ? (
                    <span className="kh-tag warn">đang mở</span>
                  ) : (
                    <span className="kh-tag done">đã xử lý</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>
              {issues.length} sự cố · {suCoMo} đang mở · Kho báo, Cung ứng đóng
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
