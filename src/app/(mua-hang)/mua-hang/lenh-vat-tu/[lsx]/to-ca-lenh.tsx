'use client'

import {
  demVtl,
  soVtl,
  tenGonVtl,
  VTL_LOC_LABEL,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import {
  ChanLuoi,
  DauCuoi,
  DauDatVe,
  HangRong,
  OMa,
  OPhai,
  ThanhLoc,
  useCuonToiDongChon,
} from '../o-luoi'
import { dvtGon, lop } from '../vtl.shared'
import type { LenhCtx } from './useLenh'

/**
 * TỜ CẢ LỆNH — mỗi vật tư một dòng ở mức lệnh (bản vẽ 3, duyệt 23/12/2026): vật tư
 * dùng chung nhiều sản phẩm gom lại, cần = cộng mọi sản phẩm, so với số đặt và số về
 * của cả lệnh. Cùng bộ cột với tờ sản phẩm, bỏ định mức, thêm "Dùng ở". Mở sẵn ô
 * "Còn phải đặt" — đây là số người mua dùng để lên đơn.
 */

const COT = 15
const RONG_LENH =
  'Chưa sản phẩm nào của lệnh được nạp định mức mua nên chưa tính được số cần. Vật tư đã đặt cho lệnh nằm ở tờ '

export function ToCaLenh({ d }: { d: LenhCtx }) {
  useCuonToiDongChon(d.chon)

  if (d.vatTu.length === 0)
    return (
      <div className="v-luoi">
        <div className="v-rong">
          <div className="ly">Lệnh này chưa có bảng kê mua</div>
          <div>
            {RONG_LENH}
            <button type="button" className="lk" onClick={() => d.setTo('ngoai')}>
              Đơn ngoài bảng kê
            </button>
            .
          </div>
        </div>
      </div>
    )

  const dem = demVtl(d.locLenh)
  const dangLoc = d.q.trim() !== '' || d.nhom !== ''
  return (
    <>
      <ThanhLoc
        xem={d.xem}
        setXem={d.setXem}
        tong={d.vatTu.length}
        dem={d.demLenh.loc}
        nhom={d.nhom}
        setNhom={d.setNhom}
        dsNhom={d.dsNhom}
        q={d.q}
        setQ={d.setQ}
      />

      <div className="v-luoi">
        <table className="v-g to-lenh">
          <colgroup>
            <col style={{ width: 92 }} />
            <col />
            <col style={{ width: 46 }} />
            <col style={{ width: 112 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 30 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 76 }} />
            <col style={{ width: 30 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 74 }} />
            <col style={{ width: 74 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 98 }} />
          </colgroup>
          <thead>
            <tr className="gh">
              <th className="rs g1" rowSpan={2}>
                Mã
              </th>
              <th className="rs g2" rowSpan={2}>
                Vật tư
              </th>
              <th className="rs" rowSpan={2}>
                ĐVT
              </th>
              <th className="rs" rowSpan={2}>
                Dùng ở
              </th>
              <th
                className="rs vg"
                rowSpan={2}
                title="Cộng số cần của mọi sản phẩm trong lệnh"
              >
                Cần
              </th>
              <th colSpan={3}>Đặt hàng</th>
              <th colSpan={3}>Nhập kho</th>
              <DauCuoi />
            </tr>
            <tr>
              <DauDatVe />
            </tr>
          </thead>
          <tbody>
            {d.locLenh.length === 0 &&
              (dangLoc ? (
                <HangRong
                  cot={COT}
                  lyDo="Không có vật tư nào khớp ô tìm và nhóm đang chọn."
                >
                  <button
                    type="button"
                    className="lk"
                    onClick={() => {
                      d.setQ('')
                      d.setNhom('')
                    }}
                  >
                    Bỏ ô tìm và nhóm
                  </button>
                </HangRong>
              ) : d.xem === 'con' ? (
                <HangRong cot={COT} lyDo="Không còn vật tư nào phải đặt thêm.">
                  {'Mọi vật tư so được đều đã có đơn đủ số. '}
                  <button type="button" className="lk" onClick={() => d.setXem('tat_ca')}>
                    Xem tất cả
                  </button>
                  {' để soát hàng về.'}
                </HangRong>
              ) : (
                <HangRong
                  cot={COT}
                  lyDo={
                    d.xem === 'tat_ca'
                      ? 'Lệnh này không có vật tư nào trong bảng kê mua.'
                      : `Không có vật tư nào ở ô “${VTL_LOC_LABEL[d.xem]}”.`
                  }
                >
                  <button type="button" className="lk" onClick={() => d.setXem('tat_ca')}>
                    Xem tất cả {d.vatTu.length} vật tư
                  </button>
                </HangRong>
              ))}
            {d.locLenh.map((v) => (
              <Dong
                key={v.key}
                v={v}
                tienTo={d.tienTo}
                dangChon={d.chon === v.key}
                onChon={() => d.setChon(d.chon === v.key ? null : v.key)}
              />
            ))}
          </tbody>
          <ChanLuoi
            truoc={11}
            soLoc={d.locLenh.length}
            tong={d.vatTu.length}
            thieu={dem.thieu}
            phaiDat={dem.phaiDat}
          />
        </table>
      </div>
    </>
  )
}

function Dong({
  v,
  tienTo,
  dangChon,
  onChon,
}: {
  v: VtlVatTu
  tienTo: string
  dangChon: boolean
  onChon: () => void
}) {
  const sp = [...new Set(v.phepTinh.map((p) => p.sp_ten))]
  return (
    <tr className={lop('bam', dangChon && 'dc')} onClick={onChon}>
      <OMa v={v} />
      <td className="g2">
        <button type="button" className="lk ten" aria-expanded={dangChon} title={v.ten}>
          {v.ten}
        </button>
      </td>
      <td className="c" title={v.dvtCan}>
        {dvtGon(v)}
      </td>
      <td className="qc" title={sp.join(' · ')}>
        {v.soSp > 1 ? `${v.soSp} sản phẩm` : tenGonVtl(sp[0] ?? '', tienTo)}
      </td>
      <td
        className={lop('n', 'm', 'k', 'vg', v.can == null && 'z')}
        title={v.khongSo ?? undefined}
      >
        {soVtl(v.can)}
      </td>
      <OPhai v={v} />
    </tr>
  )
}
