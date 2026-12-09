'use client'

import { useMemo } from 'react'
import { isoToVn } from '@/lib/date-vn'
import type { NoiNhan } from '@/lib/kho-noi-nhan'
import {
  LY_DO_XUAT_MAC_DINH,
  locLyDo,
  lyDoHien,
  tachLyDo,
  tenLoaiLyDo,
  type DauPhieuXuat,
  type LyDoCau,
} from '@/lib/kho-phieu-xuat'
import { OChu, ONgay } from '../_erp/o-nhap'
import { OTim } from '../_erp/o-tim'
import { NoiNhanTim } from '../_erp/noi-nhan-tim'

/**
 * ĐẦU PHIẾU XUẤT — Kho lối ERP · B3, dải ô nhãn–giá trị theo THỨ TỰ CÂU HỎI THẬT:
 * 1 Lý do → 2 Bộ phận nhận (tổ / phòng) → 3 Ngày (mặc định hôm nay). Ô bắt buộc
 * chỉ đỏ SAU KHI đã bấm Ghi sổ mà còn trống — đỏ lúc form mới mở là mắng người
 * chưa làm gì. State nằm ở màn.
 *
 * 04/12/2026: BỎ ô chọn lệnh sản xuất — Kho tự phân phối, phiếu xuất không gắn lệnh.
 *
 * 09/12/2026 (chủ dự án: "phần lý do xuất dùng khá bất tiện"): ô Lý do ĐIỀN SẴN "Cấp
 * cho sản xuất" — việc của 32/33 phiếu đo được — thay vì bắt chọn lại ở mỗi phiếu giữa
 * hai mã không mã nào đúng. Nhãn bỏ tiền tố mã (X6 · …): người chọn đọc chữ, mã vẫn ghi
 * vào sổ. Đang để khác mặc định thì nhãn ô nói rõ, khỏi ghi nhầm cả phiếu.
 *
 * 09/12/2026 lần hai (chủ dự án: "phần lý do có cho nhập tay không"): Lý do + Diễn giải
 * GỘP MỘT Ô gõ thẳng — hai ô thì người gõ chỉ thấy ô chọn (0/33 phiếu có diễn giải).
 * Gõ là ra câu gợi ý kèm loại; câu chưa có thì Enter / Tab ghi luôn, loại đoán theo chữ
 * (dòng nhỏ dưới ô nói loại nào), ↓ đổi loại. Phiếu vẫn lưu mã + diễn giải như cũ.
 *
 * Dựng lại 09/12/2026 (Q6): đầu phiếu MỘT hàng — loại lý do lên nhãn, bỏ hàng nút "Hay
 * dùng" (5 nơi hay dùng nay đứng đầu gợi ý của ô Nơi nhận). Trả một hàng cho lưới.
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
  /** Câu lý do máy này ghi gần đây — gợi ý đứng trước câu soạn sẵn. */
  ganDay: readonly LyDoCau[]
}) {
  const k = (need: boolean) => (need ? 'k need' : 'k')
  // Tham chiếu ỔN ĐỊNH: OTim đặt lại chữ trong ô mỗi khi `value` đổi tham chiếu.
  const lyDo = useMemo(
    () => lyDoHien(head.ly_do, head.dien_giai),
    [head.ly_do, head.dien_giai],
  )
  const thieuLyDo = thieu('ly_do') || thieu('dien_giai')
  const dienSan = head.ly_do === LY_DO_XUAT_MAC_DINH && !head.dien_giai

  return (
    <div className="kh-hc" role="group" aria-label="Đầu phiếu xuất">
      <div>
        <span className={k(thieuLyDo)}>
          <i className="kh-buoc">1</i>Lý do{dienSan ? ' · điền sẵn' : ''} · loại{' '}
          {tenLoaiLyDo(head.ly_do)}
        </span>
        <OTim<LyDoCau>
          id="xuat-ly_do"
          loc={(q) => locLyDo(q, ganDay, lyDo)}
          keyOf={(o) => `${o.ma}:${o.moi ? 'moi' : ''}:${o.cau}`}
          textOf={(o) => o.cau}
          value={lyDo}
          giuChu
          moKhiRong
          chotKhiRoi
          onPick={(o) => setH(tachLyDo(o))}
          render={(o) => (
            <span style={{ display: 'flex', gap: 18, justifyContent: 'space-between' }}>
              {o.moi ? (
                <span className="kh-lnk">Ghi “{o.cau}”</span>
              ) : (
                <span>{o.cau}</span>
              )}
              <span className="kh-mut">{tenLoaiLyDo(o.ma)}</span>
            </span>
          )}
          label="Lý do xuất"
          placeholder="gõ lý do hoặc chọn gợi ý"
          tone={thieuLyDo ? 'need' : undefined}
          width={230}
          rong="Gõ lý do xuất"
        />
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
          width={260}
          goiYGan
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
