'use client'

import type { VtlNgoai } from '@/lib/vat-tu-theo-lenh'
import { HangRong, OSo, OTim } from '../o-luoi'

/** Phần của màn Vật tư mà tờ này dùng. */
export type NgoaiCtx = {
  /** Lệnh có sản phẩm nào có số cần. */
  coTo: boolean
  lenh: { coBangKe: boolean }
  ngoai: VtlNgoai[]
  locNgoai: VtlNgoai[]
  qNgoai: string
  setQNgoai: (s: string) => void
}

// Chuỗi, không phải chữ JSX: bản dựng của Next làm rơi dấu cách đầu của khối chữ JSX
// nhiều dòng đứng sau một thẻ.
const CHAN_NGOAI =
  ' mã có đơn trong lệnh mà bảng kê mua không dòng nào chọn. Chỉ để nhìn: sắt thép, sơn, keo đặt theo lệnh chứ không theo từng sản phẩm.'
const CHAN_NGOAI_HS =
  ' mã có đơn trong lệnh mà định mức hồ sơ không có. Chỉ để nhìn: sắt thép, gỗ đặt theo lệnh chứ không theo định mức.'
const CHAN_CHUA_BK = ' mã đã có đơn cho lệnh này.'
const BAO_CHUA_BK =
  'Lệnh này chưa có bảng kê mua, hồ sơ sản phẩm cũng chưa có định mức vật tư mua nên chưa tính được số cần và số thiếu. Dưới đây là vật tư đã đặt cho lệnh.'

/**
 * ĐƠN NGOÀI BẢNG KÊ — mã có đơn trong lệnh mà bảng kê không dòng nào chọn
 * (sắt thép, sơn, keo… đặt theo lệnh). Chỉ để nhìn. Có cột Đơn nháp vì đơn nháp
 * không tính là đã đặt (C2) — thiếu cột này thì mã chỉ có đơn nháp hiện toàn số 0.
 * Lệnh CHƯA có số cần (không bảng kê mua, hồ sơ không có định mức dùng được) thì đây
 * là thứ duy nhất màn bày: mọi mã đã đặt cho lệnh. Lệnh lấy số cần từ định mức hồ sơ
 * (24/12/2026) thì "ngoài" = mã mà định mức vật tư mua của hồ sơ không có.
 */
export function TabNgoai({ d }: { d: NgoaiCtx }) {
  const co = d.coTo
  const coBk = d.lenh.coBangKe
  return (
    <>
      {!co && <div className="v-bao">{BAO_CHUA_BK}</div>}
      <div className="v-fb">
        <OTim q={d.qNgoai} setQ={d.setQNgoai} nhan="Tìm mã, tên vật tư, nhóm, số đơn" />
        <span className="day" />
      </div>
      <div className="v-luoi">
        <table className="v-g" style={{ minWidth: 960 }}>
          <colgroup>
            <col style={{ width: 128 }} />
            <col />
            <col style={{ width: 64 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 230 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Mã</th>
              <th>Vật tư</th>
              <th>ĐVT</th>
              <th>Đã đặt</th>
              <th>Đơn nháp</th>
              <th>Đã về</th>
              <th>Tồn kho</th>
              <th>Nhóm</th>
            </tr>
          </thead>
          <tbody>
            {d.locNgoai.length === 0 &&
              (d.ngoai.length === 0 ? (
                co ? (
                  <HangRong
                    cot={8}
                    lyDo={
                      coBk
                        ? 'Mọi mã có đơn trong lệnh đều đã nằm trong bảng kê mua.'
                        : 'Mọi mã có đơn trong lệnh đều nằm trong định mức hồ sơ.'
                    }
                  >
                    Không có gì phải soát thêm ở đây.
                  </HangRong>
                ) : (
                  <HangRong cot={8} lyDo="Lệnh này chưa có đơn mua nào.">
                    Đơn đặt cho lệnh sẽ hiện ở đây ngay khi có.
                  </HangRong>
                )
              ) : (
                <HangRong cot={8} lyDo="Không có mã nào khớp ô tìm.">
                  <button type="button" className="lk" onClick={() => d.setQNgoai('')}>
                    Bỏ ô tìm
                  </button>
                </HangRong>
              ))}
            {d.locNgoai.map((n) => (
              <tr key={n.key}>
                <th title={n.ma ?? undefined}>{n.ma ?? <span className="z">—</span>}</th>
                <td title={n.ten}>{n.ten}</td>
                <td className="c">{n.dvt}</td>
                <OSo x={n.dat} title={n.don.join(' · ')} />
                <OSo x={n.nhap} title={n.don.join(' · ')} />
                <OSo x={n.ve} />
                <OSo x={n.ton} />
                <td title={n.nhom}>{n.nhom}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={8}>
                <b>{d.locNgoai.length}</b>
                {d.locNgoai.length !== d.ngoai.length && ` / ${d.ngoai.length}`}
                {!co ? CHAN_CHUA_BK : coBk ? CHAN_NGOAI : CHAN_NGOAI_HS}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
