'use client'

import Link from 'next/link'
import { buildEditCols, type CotNguon } from '@/app/(san-xuat)/thongke/ghi/ghi.shared'
import type { BanNhap } from '../cong-doan.shared'
import type { CtCtx } from './useCongDoanCt'

const so = (n: number) => n.toLocaleString('vi-VN')
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

/** Bản nháp → đầu vào của `buildEditCols` (ô riêng chưa đặt tên vẫn chiếm một cột). */
function nguon(n: BanNhap): CotNguon {
  return {
    stage_cfg: { core: n.meta.core },
    stage_fields: n.fields.map((f, i) => ({
      field_key: f.field_key || `__moi${i}`,
      label: f.label.trim() || 'Ô mới',
      kind: f.kind,
      options: null,
      required: f.required,
    })),
  }
}

/**
 * FACTBOX bên phải trang công đoạn: (1) cột thống kê sẽ thấy ở Ghi sản lượng — dựng
 * bằng CHÍNH `buildEditCols` của lưới ghi từ bản đang sửa, dòng khác bản đã lưu tô
 * nền; (2) đang dùng tới đâu (phiếu · dòng sổ · ghi cuối); (3) ai sửa được.
 */
export function FactBox({
  d,
  dongSo,
  maQua,
}: {
  d: CtCtx
  dongSo: number
  /** Số mã khai đi qua (lib/sp-di-qua); null = đếm theo bộ, mọi SP qua. */
  maQua: number | null
}) {
  const { stage, nhap } = d
  const cols = buildEditCols(nguon(nhap), true)
  const cu = buildEditCols(nguon(d.goc), true)
  const khacCu = (c: (typeof cols)[number]) =>
    !cu.some((x) => x.key === c.key && x.label === c.label && x.required === c.required)
  const ten = nhap.label.trim() || stage.label

  return (
    <aside className="cd-fb-w" aria-label="Thông tin công đoạn">
      <div className="cd-fb">
        <span className="lb">Thống kê thấy khi ghi {ten}</span>
        <span className="cd-hint">
          Theo bản đang sửa · đứng sau các cột mã hàng, phải làm, đã làm
        </span>
        <table className="sx-tb cd-xem" aria-label={`Cột gõ khi ghi ${ten}`}>
          <colgroup>
            <col style={{ width: '26px' }} />
            <col style={{ width: 'auto' }} />
            <col style={{ width: '84px' }} />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="r">
                #
              </th>
              <th scope="col">Cột</th>
              <th scope="col">Bắt buộc</th>
            </tr>
          </thead>
          <tbody>
            {cols.map((c, i) => {
              const chg = khacCu(c) ? 'chg' : undefined
              return (
                <tr key={c.key}>
                  <td className={['r num mut', chg].filter(Boolean).join(' ')}>
                    {i + 1}
                  </td>
                  <td
                    className={chg}
                    title={c.detail ? 'Chỉ hiện khi bật "Cột chi tiết"' : c.label}
                  >
                    {c.label}
                    {c.detail && <span className="mut"> · chi tiết</span>}
                  </td>
                  <td className={chg}>
                    {c.required ? 'Có' : c.key === 'reason' ? 'khi có lỗi' : ''}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="cd-fb">
        <span className="lb">Đang dùng</span>
        <div className="kv">
          <span>Phiếu đã ghi</span>
          <span className="num">{so(stage.doc_count)}</span>
        </div>
        <div className="kv">
          <span>Dòng sổ</span>
          <span className="num">{so(dongSo)}</span>
        </div>
        <div className="kv">
          <span>Mã đi qua</span>
          <span className="num">{maQua === null ? 'mọi SP' : so(maQua)}</span>
        </div>
        <div className="kv">
          <span>Ghi cuối</span>
          <span className="num">{stage.doc_last ? dmy(stage.doc_last) : '—'}</span>
        </div>
        {stage.doc_count > 0 ? (
          <Link
            className="lnk"
            href={`/thongke/so-cong-doan/thang?cd=${encodeURIComponent(stage.code)}`}
          >
            Mở Sổ công đoạn › {stage.label}
          </Link>
        ) : (
          <span className="cd-hint">Chưa ghi phiếu nào — còn đổi được cách đếm</span>
        )}
      </div>
      <div className="cd-fb">
        <span className="lb">Ai sửa được</span>
        <span>Quản trị · Quản lý SX · Thống kê</span>
      </div>
    </aside>
  )
}
