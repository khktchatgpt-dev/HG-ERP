'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import {
  demVtl,
  dmVtl,
  soVtl,
  VTL_LOC_LABEL,
  type VtlDong,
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
import { duongBangKe, duongHoSoSp, dvtGon, haiDong, lop } from '../vtl.shared'
import type { DemNhom, LenhCtx } from './useLenh'

/**
 * TỜ SẢN PHẨM — mỗi sản phẩm của lệnh một tờ như sheet Excel của anh Hiếu (bản vẽ 3,
 * duyệt 23/12/2026). Mỗi vật tư một dòng kể đủ theo thứ tự của file: định mức → cần
 * → đặt hàng → nhập kho → còn thiếu → còn phải đặt → tồn kho → tình trạng.
 *
 * Vật tư dùng chung nhiều sản phẩm (hoặc mua theo đơn vị khác) bày HAI dòng: dòng
 * trên là định mức và số cần của RIÊNG sản phẩm, dòng con "↳ Cả lệnh" là số cần,
 * đặt, về của cả lệnh — đơn mua đặt cho cả lệnh nên không chia cho từng sản phẩm.
 *
 * Tờ này CHỈ XEM (bản vẽ 5, duyệt 23/12/2026): không còn cột Rà và ô lọc theo việc rà.
 * Dải sản phẩm có một lối sang trang Bảng kê mua, kèm số dòng còn chưa rà.
 *
 * Mỗi LOẠI vật tư của sản phẩm một nguồn (24/12/2026): loại bảng kê mua đang có dòng
 * thì lấy bảng kê, loại còn lại dựng từ định mức hồ sơ (mọi loại vật tư mua, trừ khung
 * và gỗ). Dải sản phẩm ghi từng nguồn kèm lối sang: hồ sơ sản phẩm và / hoặc Bảng kê mua.
 */

const COT = 16
// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const RONG_SP =
  'Sản phẩm chưa có bảng kê mua. Xem số đặt và số về của lệnh ở tờ '
const RONG_LAP = 'Lập bảng kê mua cho sản phẩm này ›'
const RONG_HS_TRONG = 'Sản phẩm chưa có bảng kê mua, hồ sơ cũng chưa có định mức'
const RONG_HS_KHAC = 'Định mức hồ sơ của sản phẩm mới có khung, gỗ, chưa có vật tư mua'
const RONG_HS_TIEP =
  'Số cần hiện khi hồ sơ sản phẩm có định mức vật tư mua hoặc khi có bảng kê mua. Số đặt và số về của lệnh ở tờ '
const HS_NGUON = 'Số cần theo '
// Chỉ nói khi hồ sơ ĐÃ được xác nhận: đo 24/12/2026 chưa hồ sơ nào có dấu xác nhận, nên
// câu "chưa xác nhận" sẽ hiện ở mọi sản phẩm và không nói được gì.
const HS_DA_XN = ' · Kỹ thuật đã xác nhận'
const HS_GHI = 'Mọi loại vật tư mua trong định mức. Khung, gỗ không lấy số cần từ định mức.'
const HS_DONG = ' dòng theo '

/** Nguồn số cần của một nhóm — mỗi loại vật tư của sản phẩm chỉ một nguồn. */
const nguonNhom = (c: DemNhom) =>
  c.hs === 0
    ? 'theo bảng kê mua'
    : c.hs === c.n
      ? 'theo định mức hồ sơ'
      : 'theo bảng kê mua và định mức hồ sơ'

/** `haiNguon`: sản phẩm có cả hai nguồn — khi đó mỗi nhóm nói nó lấy số từ đâu. */
const ghiNhom = (c: DemNhom | undefined, haiNguon: boolean) =>
  c
    ? [
        `${c.n} vật tư`,
        c.phaiDat ? `${c.phaiDat} còn phải đặt` : '',
        c.choVe ? `${c.choVe} chờ về` : '',
        haiNguon ? nguonNhom(c) : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : ''

const nhanCon = (v: VtlVatTu) =>
  v.soSp > 1
    ? `↳ Cả lệnh · ${v.soSp} sản phẩm`
    : v.soDong > 1
      ? `↳ Gộp ${v.soDong} dòng cùng vật tư`
      : '↳ Theo đơn vị mua'

export function ToSanPham({ d }: { d: LenhCtx }) {
  useCuonToiDongChon(d.chon)
  const sp = d.spDang
  if (!sp) return null

  if (sp.soDong === 0) {
    const den = d.vatTu.length > 0 ? 'lenh' : 'ngoai'
    return (
      <div className="v-luoi">
        <div className="v-rong">
          <div className="ly">
            {!sp.hs
              ? 'Sản phẩm này chưa có bảng kê mua'
              : sp.hs.tong === 0
                ? RONG_HS_TRONG
                : RONG_HS_KHAC}
          </div>
          <div>
            {sp.hs ? RONG_HS_TIEP : RONG_SP}
            <button type="button" className="lk" onClick={() => d.setTo(den)}>
              {den === 'lenh'
                ? 'Cả lệnh'
                : d.lenh.coBangKe
                  ? 'Đơn ngoài bảng kê'
                  : 'Đơn đã đặt cho lệnh'}
            </button>
            .
          </div>
          {sp.hs && (
            <div>
              <Link className="lk" href={duongHoSoSp(sp.id)}>
                {sp.hs.tong > 0
                  ? `Hồ sơ sản phẩm · ${sp.hs.tong} dòng định mức ›`
                  : 'Hồ sơ sản phẩm ›'}
              </Link>
            </div>
          )}
          {d.duocSua && (
            <div>
              <Link className="lk" href={duongBangKe(d.lenh.id, { sp: sp.id })}>
                {RONG_LAP}
              </Link>
            </div>
          )}
        </div>
      </div>
    )
  }

  const rows = d.dongLoc
  const dem = demVtl(rows.map((r) => d.vtBy.get(r.vt)!))
  /** Các ô lọc phụ đang bật (ô tìm, nhóm) — nói đúng tên khi lưới rỗng. */
  const locPhu = [d.q.trim() !== '' && 'ô tìm', d.nhom !== '' && 'nhóm'].filter(Boolean)
  /** Số dòng dựng từ định mức hồ sơ; phần còn lại (`soBk`) là dòng bảng kê mua. */
  const soHs = sp.soDong - sp.soBk
  const chuaRa = sp.soBk - sp.daRa

  return (
    <>
      <div className="v-spf">
        <b className="tsp" title={sp.ten}>
          {sp.ten}
        </b>
        <i className="v" />
        <span className="m">{sp.code}</span>
        {sp.maKhach && (
          <>
            <i className="v" />
            <span>
              {'Mã khách '}
              <b className="m">{sp.maKhach}</b>
            </span>
          </>
        )}
        <i className="v" />
        <span>
          {'Phải làm '}
          <b className="m">{soVtl(sp.sl)}</b>
          {sp.dvt ? ` ${sp.dvt.toLowerCase()}` : ''}
        </span>
        <i className="v" />
        <span>
          <b className="m">{sp.soDong}</b>
          {' vật tư'}
        </span>
        <i className="v" />
        {soHs > 0 && (
          <span title={HS_GHI}>
            {sp.soBk > 0 ? (
              <>
                <b className="m">{soHs}</b>
                {HS_DONG}
              </>
            ) : (
              HS_NGUON
            )}
            <Link className="lk" href={duongHoSoSp(sp.id)}>
              định mức hồ sơ ›
            </Link>
            {sp.hs?.xacNhan && HS_DA_XN}
          </span>
        )}
        {soHs > 0 && sp.soBk > 0 && <i className="v" />}
        {sp.soBk > 0 && (
          <Link
            className="lk"
            href={duongBangKe(d.lenh.id, {
              sp: sp.id,
              ra: chuaRa > 0 ? 'chua_ra' : null,
            })}
            title="Mở bảng kê mua của sản phẩm này"
          >
            {chuaRa > 0 ? 'Bảng kê chưa rà ' : 'Bảng kê đã rà '}
            <b className="m">{chuaRa > 0 ? chuaRa : sp.daRa}</b>
            {` / ${sp.soBk} ›`}
          </Link>
        )}
      </div>

      <ThanhLoc
        xem={d.xem}
        setXem={d.setXem}
        tong={sp.soDong}
        dem={sp.loc}
        nhom={d.nhom}
        setNhom={d.setNhom}
        dsNhom={d.dsNhom}
        q={d.q}
        setQ={d.setQ}
      />

      <div className="v-luoi">
        <table className="v-g to-sp">
          <colgroup>
            <col style={{ width: 82 }} />
            <col />
            <col style={{ width: 118 }} />
            <col style={{ width: 46 }} />
            <col style={{ width: 54 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 30 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 30 }} />
            <col style={{ width: 50 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 66 }} />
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
                Quy cách
              </th>
              <th className="rs" rowSpan={2}>
                ĐVT
              </th>
              <th colSpan={2}>Định mức</th>
              <th colSpan={3}>Đặt hàng</th>
              <th colSpan={3}>Nhập kho</th>
              <DauCuoi />
            </tr>
            <tr>
              <th title="Định mức cho một sản phẩm">ĐM/SP</th>
              <th className="vg" title="Số sản phẩm phải làm × định mức">
                Cần
              </th>
              <DauDatVe />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 &&
              (locPhu.length > 0 ? (
                <HangRong
                  cot={COT}
                  lyDo={`Không có vật tư nào khớp ${locPhu.join(', ')} đang chọn.`}
                >
                  <button
                    type="button"
                    className="lk"
                    onClick={() => {
                      d.setQ('')
                      d.setNhom('')
                    }}
                  >
                    {`Bỏ ${locPhu.join(', ')}`}
                  </button>
                </HangRong>
              ) : (
                <HangRong
                  cot={COT}
                  lyDo={
                    d.xem === 'tat_ca'
                      ? 'Tờ này không có vật tư nào.'
                      : `Sản phẩm này không có vật tư nào ở ô “${VTL_LOC_LABEL[d.xem]}”.`
                  }
                >
                  <button type="button" className="lk" onClick={() => d.setXem('tat_ca')}>
                    Xem tất cả {sp.soDong} vật tư
                  </button>
                </HangRong>
              ))}
            {d.locSp.map(([ten, ds]) => (
              <Fragment key={ten}>
                <tr className="nh">
                  <td colSpan={COT}>
                    <span className="dinh">
                      {ten}
                      <span className="sl">
                        {ghiNhom(d.demNhom.get(ten), sp.nguon === 'ca_hai')}
                      </span>
                    </span>
                  </td>
                </tr>
                {ds.map((r) => (
                  <DongSp
                    key={r.id}
                    r={r}
                    v={d.vtBy.get(r.vt)!}
                    dangChon={d.chon === r.id}
                    onChon={() => d.setChon(d.chon === r.id ? null : r.id)}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
          <ChanLuoi
            truoc={12}
            soLoc={rows.length}
            tong={sp.soDong}
            thieu={dem.thieu}
            phaiDat={dem.phaiDat}
          />
        </table>
      </div>
    </>
  )
}

function DongSp({
  r,
  v,
  dangChon,
  onChon,
}: {
  r: VtlDong
  v: VtlVatTu
  dangChon: boolean
  onChon: () => void
}) {
  const trai = (
    <>
      <OMa v={v} />
      <td className="g2">
        <button type="button" className="lk ten" aria-expanded={dangChon} title={r.ten}>
          {r.ten}
        </button>
      </td>
      <td className="qc" title={r.quyCach ?? undefined}>
        {r.quyCach ?? ''}
      </td>
      <td className="c" title={r.dvt}>
        {r.dvt}
      </td>
      <td className={lop('n', 'm', r.dm == null && 'z')}>{dmVtl(r.dm)}</td>
      <td className={lop('n', 'm', 'k', 'vg', r.canSp == null && 'z')}>
        {soVtl(r.canSp)}
      </td>
    </>
  )
  if (!haiDong(v))
    return (
      <tr className={lop('bam', dangChon && 'dc')} onClick={onChon}>
        {trai}
        <OPhai v={v} />
      </tr>
    )
  const sp = [...new Set(v.phepTinh.map((p) => p.sp_ten))]
  return (
    <>
      <tr className={lop('bam', 'cha', dangChon && 'dc')} onClick={onChon}>
        {trai}
        <td className="noi" colSpan={10} />
      </tr>
      <tr className={lop('bam', 'con', dangChon && 'dc')} onClick={onChon}>
        <th className="g1" />
        <td className="g2 nc" title={sp.join(' · ')}>
          {nhanCon(v)}
        </td>
        <td className="qc">
          {v.quyDoi != null ? `1 ${dvtGon(v)} = ${soVtl(v.quyDoi)} ${v.dvt}` : ''}
        </td>
        <td className="c" title={v.dvtCan}>
          {dvtGon(v)}
        </td>
        <td />
        <td
          className={lop('n', 'm', 'k', 'vg', v.can == null && 'z')}
          title={v.khongSo ?? undefined}
        >
          {soVtl(v.can)}
        </td>
        <OPhai v={v} />
      </tr>
    </>
  )
}
