'use client'

import { HangRong } from '../../o-luoi'
import type { BangKeCtx } from './useBangKe'

// Chuỗi, không phải chữ JSX: bản dựng của Next làm rơi dấu cách đầu của khối chữ JSX
// nhiều dòng đứng sau một thẻ.
const CHAN_HOI =
  ' chỗ máy không tự quyết được khi dựng bảng kê — cùng nội dung với tờ “Cần hỏi” của file Excel đã gửi rà.'

/**
 * CẦN HỎI — chỗ máy không tự quyết được khi dựng bảng kê (lệch giữa file BOM và đơn
 * mua, mã khớp chưa chắc), của MỌI sản phẩm trong lệnh. Cùng nội dung với tờ "Cần hỏi"
 * của file Excel. Bấm tên vật tư thì sang tờ của sản phẩm, mở đúng dòng để rà.
 */
export function BangCanHoi({ d }: { d: BangKeCtx }) {
  return (
    <div className="v-luoi">
      <table className="v-g" style={{ minWidth: 980 }}>
        <colgroup>
          <col style={{ width: 200 }} />
          <col style={{ width: 260 }} />
          <col />
          <col style={{ width: 184 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Sản phẩm</th>
            <th>Vật tư</th>
            <th>Chỗ cần hỏi</th>
            <th>Hỏi ai</th>
          </tr>
        </thead>
        <tbody>
          {d.canRa.length === 0 && (
            <HangRong cot={4} lyDo="Không còn chỗ nào cần hỏi.">
              Mọi dòng bảng kê máy không tự quyết được đều đã có người rà.
            </HangRong>
          )}
          {d.canRa.map((c) => (
            <tr key={c.key}>
              <td className="wrapc" title={c.sp.join(' · ')}>
                {c.sp.length > 2 ? `${c.sp.length} sản phẩm` : c.sp.join(' · ')}
              </td>
              <td>
                <button
                  type="button"
                  className="lk ten"
                  title={`Mở dòng “${c.vatTu}” để rà`}
                  onClick={() => d.moDong(c.vt)}
                >
                  {c.vatTu}
                </button>
              </td>
              <td className="wrapc">{c.cau}</td>
              <td title={c.ai ?? undefined}>{c.ai ?? <span className="z">—</span>}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
              <b>{d.canRa.length}</b>
              {CHAN_HOI}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
