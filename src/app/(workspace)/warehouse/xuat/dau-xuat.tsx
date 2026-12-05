'use client'

import { isoToVn } from '@/lib/date-vn'
import type { NoiNhan } from '@/lib/kho-noi-nhan'
import {
  LY_DO_XUAT_LE,
  canDienGiai,
  goiYDienGiai,
  type DauPhieuXuat,
} from '@/lib/kho-phieu-xuat'
import { OChu, ONgay } from '../_erp/o-nhap'
import { NoiNhanTim } from '../_erp/noi-nhan-tim'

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
  noiNhan,
  gan,
  today,
  thieu,
  ganDay,
}: {
  head: DauPhieuXuat
  setH: (p: Partial<DauPhieuXuat>) => void
  /** Danh mục nơi nhận (0311) + id các nơi dùng gần đây. */
  noiNhan: NoiNhan[]
  gan: string[]
  today: string
  /** Ô còn thiếu sau khi đã bấm Ghi sổ. */
  thieu: (o: 'ly_do' | 'dien_giai' | 'to') => boolean
  /** Diễn giải máy này gõ gần đây — gợi ý đứng trước câu soạn sẵn. */
  ganDay: readonly string[]
}) {
  const k = (need: boolean) => (need ? 'k need' : 'k')
  const batBuoc = canDienGiai(head.ly_do)
  const goiY = goiYDienGiai(head.ly_do, ganDay)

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
          style={{ width: 230 }}
        >
          <option value="">— chọn lý do —</option>
          {LY_DO.map((x) => (
            <option key={x.ma} value={x.ma}>
              {x.ma} · {x.nhan}
            </option>
          ))}
        </select>
      </div>

      {/* Diễn giải TỰ DO kèm mã (05/12/2026): mã giữ để báo cáo gom, chữ thì gõ gì
          cũng được; bấm vào ô thấy câu gợi ý. "Xuất khác" bắt buộc ghi. */}
      <div style={{ width: 220 }}>
        <span className={k(thieu('dien_giai'))}>
          Diễn giải{batBuoc ? ' · bắt buộc' : ''}
        </span>
        <OChu
          id="xuat-dien_giai"
          value={head.dien_giai}
          onCommit={(v) => setH({ dien_giai: v })}
          placeholder={batBuoc ? 'ghi rõ xuất để làm gì' : 'gõ tự do hoặc chọn gợi ý'}
          label="Diễn giải lý do xuất"
          tone={thieu('dien_giai') ? 'need' : undefined}
          maxLength={300}
          list="xuat-dien-giai-goi-y"
        />
        <datalist id="xuat-dien-giai-goi-y">
          {goiY.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>

      <div>
        <span className={k(thieu('to'))}>
          <i className="kh-buoc">2</i>Nơi nhận
        </span>
        <NoiNhanTim
          id="xuat-to"
          label="Nơi nhận"
          list={noiNhan}
          gan={gan}
          value={head.recipient_id ? { id: head.recipient_id, name: head.to } : null}
          onPick={(n) => setH({ to: n.name, recipient_id: n.id })}
          need={thieu('to')}
          width={300}
        />
      </div>

      <div style={{ width: 150 }}>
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
