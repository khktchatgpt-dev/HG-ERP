'use client'

import '../lenh.css'
import Link from 'next/link'

const ngay = (iso: string | null) =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : ''

const conLai = (iso: string | null, today: string): number | null => {
  if (!iso) return null
  const t = (s: string) => Date.parse(s.slice(0, 10) + 'T00:00:00Z')
  return Math.round((t(iso) - t(today)) / 86_400_000)
}

/** "quá 4 ngày" đỏ / "còn 9 ngày" mờ — chữ, không chip nền hồng. */
function Con({ n }: { n: number | null }) {
  if (n == null) return null
  return n < 0 ? (
    <span className="st-x"> · quá {-n} ngày</span>
  ) : (
    <span className="mut"> · còn {n} ngày</span>
  )
}

/**
 * ĐẦU TRANG HỒ SƠ LỆNH (03/12/2026, chủ dự án: "giao diện chỗ này khá tệ") — cùng
 * khuôn đầu trang với màn một lệnh (`../lenh.css`): tên lệnh + khách một hàng,
 * Action Pane có MỘT nút chính + vài nút thường + menu "Thêm" (trước đây sáu nút
 * to ngang hàng), dải dữ kiện một hàng có ngăn cách và hạn đứng đầu (giao khách,
 * mốc vật tư), lý do chỉnh sửa + ghi chú của Bán hàng nằm ở tab riêng (dấu vàng ở mục Bản).
 */
export function DauHoSo({
  id,
  code,
  khach,
  hang,
  dau,
  today,
  shipDate,
  mocVatTu,
  cont,
  soSp,
  tongSl,
  soDonKhach,
  onMoChinhSua,
}: {
  id: string
  code: string
  khach: string
  hang: string
  dau: {
    issued_at: string | null
    revision: number
    revised_at: string | null
    revision_note: string | null
    note: string | null
  }
  today: string
  shipDate: string | null
  mocVatTu: string | null
  cont: string | null
  soSp: number
  tongSl: number
  soDonKhach: number
  /** Bấm mục "Bản" → sang tab Chỉnh sửa & ghi chú. */
  onMoChinhSua: () => void
}) {
  const conGiao = conLai(shipDate, today)
  const conMoc = conLai(mocVatTu, today)
  return (
    <div className="ln ln ln-dau">
      <div className="ln-ph">
        <span className="crumb">
          <Link href="/mua-hang/yeu-cau">Lệnh sản xuất</Link> ›
        </span>
        <h1>{code}</h1>
        <span className="ctx">{khach}</span>
        <span className="act">
          {/* Tài liệu hồ sơ SP của cả lệnh, mỗi SP một thư mục (04/11/2026). */}
          <a className="nut pri" href={`/api/dept/supply/lsx-tai-lieu/${id}`}>
            Tải file của lệnh (.zip)
          </a>
          <Link className="nut" href={`/mua-hang/yeu-cau/${id}`}>
            Vật tư của lệnh
          </Link>
          {/* PHIẾU LỆNH gốc của Bán hàng: xem = /print/lsx/[id]. */}
          <a className="nut" href={`/print/lsx/${id}`} target="_blank" rel="noreferrer">
            Xem phiếu lệnh
          </a>
          <details className="mn">
            <summary className="nut">Thêm ▾</summary>
            <div className="mn-l">
              {/* Định mức hồ sơ SP × SL lệnh: Tổng hợp theo mã + mỗi SP một tờ. */}
              <a href={`/api/dept/supply/lsx-tai-lieu/${id}/dinh-muc`}>
                Excel định mức theo SP
              </a>
              <a href={`/api/dept/production/lsx/${id}/export`}>Xuất LSX (.xlsx)</a>
              <a href={`/api/dept/supply/lsx-report?lsx=${id}&loai=lsx`}>
                Báo cáo lệnh (.xlsx)
              </a>
            </div>
          </details>
        </span>
      </div>

      <dl className="ln-facts">
        <div>
          <dt>Giao khách</dt>
          <dd className={shipDate ? '' : 'st-w'}>
            {shipDate ? <span className="mono">{ngay(shipDate)}</span> : 'chưa có'}
            <Con n={conGiao} />
          </dd>
        </div>
        <div>
          <dt>Mốc vật tư</dt>
          <dd className={mocVatTu ? '' : 'st-w'}>
            {mocVatTu ? <span className="mono">{ngay(mocVatTu)}</span> : 'chưa có'}
            <Con n={conMoc} />
          </dd>
        </div>
        <div>
          <dt>Phát hành</dt>
          <dd className="mono">{ngay(dau.issued_at) || '—'}</dd>
        </div>
        <div>
          <dt>Bản</dt>
          <dd>
            {dau.revision ? (
              <button
                type="button"
                className="lnk st-w"
                title="Đọc lý do chỉnh sửa và ghi chú của Bán hàng"
                onClick={onMoChinhSua}
              >
                chỉnh sửa {dau.revision} · {ngay(dau.revised_at)}
              </button>
            ) : (
              'gốc'
            )}
          </dd>
        </div>
        <div>
          <dt>Sản phẩm</dt>
          <dd className="mono">{soSp}</dd>
        </div>
        <div>
          <dt>Tổng SL</dt>
          <dd className="mono">{tongSl.toLocaleString('vi-VN')}</dd>
        </div>
        <div>
          <dt>Cont</dt>
          <dd className={cont ? '' : 'st-w'}>{cont || 'chưa khai'}</dd>
        </div>
        <div>
          <dt>Đơn khách</dt>
          <dd className={soDonKhach ? 'mono' : 'st-w'} title={hang || undefined}>
            {soDonKhach || 'không có'}
          </dd>
        </div>
      </dl>
    </div>
  )
}
