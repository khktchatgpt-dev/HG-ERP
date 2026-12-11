'use client'

import type { ReactNode } from 'react'
import { ngay } from '@/lib/kho-hang-ve'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'

/**
 * DẢI THÔNG TIN ĐƠN của trang một đơn mua (01/12/2026, chủ dự án: "trang sơ sài")
 * — sự thật của đơn Kho cần khi nhận: ngày đặt, hẹn về, thời hạn, số HĐ / số phiếu
 * NCC, người đặt; "Nhận hàng tại" CHỈ khi khác xưởng nhà (Kho phải đi lấy); ghi
 * chú đơn trong khung vàng. Không lặp số đếm đã có ở đầu trang.
 */
export function ThongTinDon({
  po,
  today,
  giaoKhac,
  chuoi,
}: {
  po: HangCuaDonData['po']
  today: string
  giaoKhac: boolean
  /** Chuỗi Lệnh → đơn → các PNK (B2 07/12/2026) — đứng cuối dải, sát phải. */
  chuoi?: ReactNode
}) {
  return (
    <>
      {/* Thông tin đơn Kho cần khi nhận — sự thật của đơn, không lặp số đếm ở trên. */}
      <div className="kh-hc" role="group" aria-label="Thông tin đơn">
        <div>
          <span className="k">Ngày đặt</span>
          <span className="v kh-num">
            {po.ordered_at ? ngay(po.ordered_at, today) : '—'}
          </span>
        </div>
        <div>
          <span className="k">Hẹn về</span>
          <span className="v kh-num">
            {po.expected_at ? ngay(po.expected_at, today) : 'chưa hẹn'}
          </span>
        </div>
        {po.thoi_han && (
          <div style={{ maxWidth: 340, minWidth: 0 }}>
            <span className="k">Thời hạn giao</span>
            <span className="v" title={po.thoi_han}>
              {po.thoi_han}
            </span>
          </div>
        )}
        {(po.contract_no || po.supplier_doc_no) && (
          <div>
            <span className="k">Số HĐ · số phiếu NCC</span>
            <span className="v kh-num">
              {[po.contract_no, po.supplier_doc_no].filter(Boolean).join(' · ')}
            </span>
          </div>
        )}
        <div>
          <span className="k">Phụ trách (Cung ứng)</span>
          <span className="v">
            {po.phu_trach ? (
              <>
                {po.phu_trach.ten}
                {po.phu_trach.chuc && (
                  <span className="kh-mut"> · {po.phu_trach.chuc}</span>
                )}
                {' · '}
                {po.phu_trach.sdt ? (
                  <a
                    className="kh-lnk kh-num"
                    href={`tel:${po.phu_trach.sdt.replace(/[^\d+]/g, '')}`}
                  >
                    {po.phu_trach.sdt}
                  </a>
                ) : (
                  <span className="kh-mut">chưa có số điện thoại</span>
                )}
              </>
            ) : (
              (po.assignee_name ?? '—')
            )}
          </span>
        </div>
        {giaoKhac && (
          <div style={{ flex: '1 1 220px', minWidth: 0 }}>
            <span className="k">Nhận hàng tại</span>
            <span
              className="v kh-warn"
              title={po.giao_tai ?? ''}
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {po.giao_tai}
            </span>
          </div>
        )}
        {chuoi && (
          <div className="dm-chuoi-o">
            <span className="k">Chứng từ</span>
            <span className="v">{chuoi}</span>
          </div>
        )}
      </div>
      {po.note && (
        <div className="kh-note">
          <span className="tag">Ghi chú đơn</span>
          <span style={{ whiteSpace: 'pre-line' }}>{po.note}</span>
        </div>
      )}
    </>
  )
}
