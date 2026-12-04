'use client'

import { isoToVn } from '@/lib/date-vn'
import { searchMatcher } from '@/lib/search-text'
import { LY_DO_XUAT_LE, type DauPhieuXuat } from '@/lib/kho-phieu-xuat'
import { OChu, ONgay } from '../_erp/o-nhap'
import { OTim } from '../_erp/o-tim'

/** Lý do chọn được khi xuất — bỏ mã đòi gắn lệnh sản xuất (X2): xuất kho không chọn lệnh. */
const LY_DO = LY_DO_XUAT_LE.filter((x) => !x.doiUng.includes('lsx'))

/**
 * ĐẦU PHIẾU XUẤT — Kho lối ERP · B3, dải ô nhãn–giá trị theo THỨ TỰ CÂU HỎI THẬT:
 * 1 Lý do → 2 Bộ phận nhận (tổ / phòng) → 3 Ngày (mặc định hôm nay). Ô bắt buộc
 * chỉ đỏ SAU KHI đã bấm Ghi sổ mà còn trống — đỏ lúc form mới mở là mắng người
 * chưa làm gì. State nằm ở màn.
 *
 * 04/12/2026: BỎ ô chọn lệnh sản xuất — Kho tự phân phối, phiếu xuất không gắn lệnh.
 */
export function DauXuat({
  head,
  setH,
  phong,
  today,
  thieu,
}: {
  head: DauPhieuXuat
  setH: (p: Partial<DauPhieuXuat>) => void
  phong: string[]
  today: string
  /** Ô còn thiếu sau khi đã bấm Ghi sổ. */
  thieu: (o: 'ly_do' | 'to') => boolean
}) {
  const k = (need: boolean) => (need ? 'k need' : 'k')

  return (
    <div className="kh-hc" role="group" aria-label="Đầu phiếu xuất">
      <div>
        <span className={k(thieu('ly_do'))}>
          <i className="kh-buoc">1</i>Lý do
        </span>
        <select
          id="xuat-ly_do"
          className={thieu('ly_do') ? 'kh-o need' : 'kh-o'}
          value={head.ly_do}
          onChange={(e) => setH({ ly_do: e.target.value })}
          aria-label="Lý do xuất"
          style={{ width: 280 }}
        >
          <option value="">— chọn lý do —</option>
          {LY_DO.map((x) => (
            <option key={x.ma} value={x.ma}>
              {x.ma} · {x.nhan}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className={k(thieu('to'))}>
          <i className="kh-buoc">2</i>Bộ phận nhận
        </span>
        <span id="xuat-to" tabIndex={-1}>
          <OTim<string>
            items={phong}
            khop={(p, q) => searchMatcher(q)([p])}
            keyOf={(p) => p}
            textOf={(p) => p}
            value={head.to || null}
            giuChu
            onPick={(p) => setH({ to: p })}
            render={(p) => p}
            label="Bộ phận nhận"
            placeholder="gõ tên phòng / tổ…"
            tone={thieu('to') ? 'need' : undefined}
            width={220}
          />
        </span>
      </div>

      <div style={{ width: 190 }}>
        <span className="k">Người lấy</span>
        <OChu
          value={head.nguoi_lay}
          onCommit={(v) => setH({ nguoi_lay: v })}
          placeholder="không bắt buộc"
          label="Người lấy"
        />
      </div>

      <div style={{ width: 140 }}>
        <span className="k">
          <i className="kh-buoc">3</i>Ngày{head.doc_date === today ? ' · hôm nay' : ''}
        </span>
        <ONgay
          value={head.doc_date}
          onChange={(v) => setH({ doc_date: v })}
          label="Ngày chứng từ"
        />
      </div>
      {head.doc_date && head.doc_date !== today && (
        <div style={{ justifyContent: 'center' }}>
          <span className="kh-warn" style={{ fontSize: 11.5 }}>
            ghi lùi về {isoToVn(head.doc_date)}
          </span>
        </div>
      )}
    </div>
  )
}
