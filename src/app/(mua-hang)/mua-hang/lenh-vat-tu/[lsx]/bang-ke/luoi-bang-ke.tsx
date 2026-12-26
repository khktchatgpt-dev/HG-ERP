'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { cauQuyDoi, RA_LOC, RA_LOC_LABEL, type RaLoc } from '@/lib/bang-ke-mua-sua'
import { laLoaiMua, loaiCuaNhom, nhanLoai } from '@/lib/vat-tu-lenh-ho-so'
import { dmVtl, tenGonVtl, type VtlDong, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'
import { HangRong, OTim, useCuonToiDongChon } from '../../o-luoi'
import { duongHoSoSp, lop } from '../../vtl.shared'
import type { BangKeCtx, DemNhom } from './useBangKe'

/**
 * TỜ SẢN PHẨM của trang BẢNG KÊ MUA (bản vẽ 5, duyệt 23/12/2026) — mỗi dòng bảng kê
 * một hàng, kể đúng thứ người rà cần nhìn: dòng bảng kê (vật tư · quy cách · định mức ·
 * đơn vị) → mã kho đã gắn (mã · tên trong danh mục · quy đổi) → có so cần – đặt không →
 * dùng chung mấy sản phẩm → còn phải hỏi ai. KHÔNG có số đặt, số về: đó là trang Theo dõi.
 *
 * Lưới không có ô nhập — sửa một dòng ở ngăn dưới lưới (`ngan-sua.tsx`), thêm một dòng
 * bằng nút "+ Thêm vật tư" trên thanh lọc (`ngan-them.tsx`). Ô lọc đếm bằng `demRa`, lọc
 * bằng `thuocRa` (hook): bấm ô nào ra đúng số dòng ô đó vừa đếm.
 *
 * Dải sản phẩm nói loại nào KHÔNG nằm trong bảng kê vì định mức hồ sơ đang lo, kèm lối
 * sang hồ sơ (24/12/2026) — bảng kê chỉ lập cho loại hồ sơ chưa có. Sản phẩm chưa có
 * dòng nào vẫn có tờ: nói số cần đang lấy từ đâu và có nút "+ Thêm vật tư" để lập.
 *
 * Đầu mỗi nhóm có lối "Cập nhật vào hồ sơ ›" (24/12/2026) cho người được ghi định mức hồ
 * sơ: mở ngăn xem trước của LOẠI vật tư mà nhóm đó thuộc về (`ngan-ho-so.tsx`).
 */

const COT = 11
// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const HS_LO = 'Theo định mức hồ sơ: '
const HS_LO_GHI =
  'Các loại này lấy số cần từ định mức hồ sơ sản phẩm nên không lập trong bảng kê mua. Thêm, sửa ở hồ sơ sản phẩm.'
const RONG_CO_HS = 'Số cần của sản phẩm này đang lấy từ định mức hồ sơ'
const RONG_CO_HS_TIEP =
  'Loại vật tư hồ sơ chưa có định mức thì lập bảng kê mua, từng loại một.'
const RONG_HS_DU =
  'Mọi loại vật tư mua của sản phẩm đã có định mức hồ sơ. Thêm, sửa ở hồ sơ sản phẩm.'
const RONG_CHUA = 'Sản phẩm này chưa có bảng kê mua'
const RONG_CHUA_TIEP =
  'Hồ sơ sản phẩm cũng chưa có định mức vật tư mua. Lập bảng kê mua cho từng loại vật tư.'
const RONG_CHI_XEM = ' Người soạn đơn mua của Cung ứng lập được.'

const VE_HS = 'Cập nhật vào hồ sơ ›'

const ghiNhom = (c: DemNhom | undefined) =>
  c ? `${c.n} dòng · ${c.chuaRa > 0 ? `${c.chuaRa} chưa rà` : 'đã rà hết'}` : ''

/**
 * Dải sản phẩm: tên · mã · mã khách · số dòng · đã rà · loại định mức hồ sơ đang lo. Sản
 * phẩm chưa có dòng nào thì không bày hai số đếm (0 dòng, đã rà 0 / 0 không nói được gì).
 */
function DaiSp({ d }: { d: BangKeCtx }) {
  const sp = d.spDang
  if (!sp) return null
  const tenHs = `${d.hsLo.map(nhanLoai).join(', ')} ›`
  return (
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
      {sp.soDong > 0 && (
        <>
          <i className="v" />
          <span>
            <b className="m">{sp.soDong}</b>
            {' dòng'}
          </span>
          <i className="v" />
          <span>
            {'đã rà '}
            <b className="m">{d.demRaSp.da_ra}</b>
            {` / ${sp.soDong}`}
          </span>
        </>
      )}
      <i className="v" />
      <span className="l">Dùng cho mọi lệnh có mã này</span>
      {d.hsLo.length > 0 && (
        <>
          <i className="v" />
          <span title={HS_LO_GHI}>
            {HS_LO}
            {/* Đang sửa / thêm dở: giữ bản nháp, không rời trang không một lời. */}
            {d.nhapDo ? (
              <button type="button" className="lk" onClick={d.giuNhap}>
                {tenHs}
              </button>
            ) : (
              <Link className="lk" href={duongHoSoSp(sp.id)}>
                {tenHs}
              </Link>
            )}
          </span>
        </>
      )}
    </div>
  )
}

export function LuoiBangKe({ d }: { d: BangKeCtx }) {
  // Khoá theo dòng ĐANG CÓ trong lưới: dòng vừa thêm chỉ hiện sau khi dữ liệu mới về.
  useCuonToiDongChon(d.dongChon?.id ?? null)
  const sp = d.spDang
  if (!sp) return null

  // Chưa có dòng nào: nói số cần đang lấy từ đâu, và lối lập bảng kê cho loại còn thiếu.
  if (sp.soDong === 0) {
    const coHs = d.hsLo.length > 0
    return (
      <>
        <DaiSp d={d} />
        <div className="v-luoi">
          <div className="v-rong">
            <div className="ly">{coHs ? RONG_CO_HS : RONG_CHUA}</div>
            <div>
              {!d.conLoaiLap ? RONG_HS_DU : coHs ? RONG_CO_HS_TIEP : RONG_CHUA_TIEP}
              {d.conLoaiLap && !d.duocSua && RONG_CHI_XEM}
            </div>
            {d.duocSua && d.conLoaiLap && !d.themDang && (
              <div className="them">
                <button
                  type="button"
                  className="b pc"
                  disabled={d.ban}
                  title={`Thêm dòng đầu tiên vào bảng kê mua của ${sp.code}`}
                  onClick={d.moThem}
                >
                  + Thêm vật tư
                </button>
              </div>
            )}
          </div>
        </div>
      </>
    )
  }

  const rows = d.dongLoc
  /** Các ô lọc phụ đang bật (ô tìm, nhóm) — nói đúng tên khi lưới rỗng. */
  const locPhu = [d.q.trim() !== '' && 'ô tìm', d.nhom !== '' && 'nhóm'].filter(Boolean)
  const o = (k: RaLoc | '', nhan: string, n: number) => (
    <button
      key={k}
      type="button"
      className="chip"
      aria-pressed={d.raLoc === k}
      onClick={() => d.setRaLoc(k)}
    >
      {nhan} <span className="c">{n}</span>
    </button>
  )

  return (
    <>
      <DaiSp d={d} />

      <div className="v-fb">
        <span className="cg" role="group" aria-label="Lọc theo việc rà">
          {o('', 'Tất cả', sp.soDong)}
          {RA_LOC.map((k) => o(k, RA_LOC_LABEL[k], d.demRaSp[k]))}
        </span>
        <select
          className="sel"
          value={d.nhom}
          onChange={(e) => d.setNhom(e.target.value)}
          aria-label="Nhóm vật tư"
        >
          <option value="">Nhóm: tất cả</option>
          {d.dsNhom.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span className="day" />
        {d.duocSua && d.conLoaiLap && (
          <button
            type="button"
            className="b pc"
            disabled={d.ban}
            title={`Thêm một dòng vào bảng kê mua của ${sp.code}`}
            onClick={d.moThem}
          >
            + Thêm vật tư
          </button>
        )}
        <OTim q={d.q} setQ={d.setQ} nhan="Tìm mã, tên vật tư" />
      </div>

      <div className="v-luoi">
        <table className="v-g bk co-ra">
          <colgroup>
            <col style={{ width: 24 }} />
            <col />
            <col style={{ width: 108 }} />
            <col style={{ width: 58 }} />
            <col style={{ width: 56 }} />
            <col style={{ width: 86 }} />
            <col style={{ width: 168 }} />
            <col style={{ width: 132 }} />
            <col style={{ width: 72 }} />
            <col style={{ width: 48 }} />
            <col style={{ width: 96 }} />
          </colgroup>
          <thead>
            <tr className="gh">
              <th className="rs g0" rowSpan={2} title="Đã có người rà dòng này">
                Rà
              </th>
              <th colSpan={4}>Dòng bảng kê</th>
              <th colSpan={3}>Mã kho</th>
              <th className="rs" rowSpan={2} title="Dòng không so số cần với số đặt">
                So cần
                <br />– đặt
              </th>
              <th
                className="rs"
                rowSpan={2}
                title="Số sản phẩm của lệnh cùng dùng vật tư này"
              >
                Dùng
                <br />
                chung
              </th>
              <th
                className="rs"
                rowSpan={2}
                title="Chỗ máy chưa tự quyết được, cần hỏi ai"
              >
                Cần hỏi
              </th>
            </tr>
            <tr>
              <th className="g2">Vật tư</th>
              <th>Quy cách</th>
              <th title="Định mức cho một sản phẩm">ĐM/SP</th>
              <th className="vg">ĐVT</th>
              <th>Mã</th>
              <th>Tên trong danh mục</th>
              <th
                className="vg"
                title="Trống: mã cùng đơn vị với dòng. Chữ nhạt: máy đang tính 1 : 1, chưa ai khai"
              >
                Quy đổi
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 &&
              (locPhu.length > 0 ? (
                <HangRong
                  cot={COT}
                  lyDo={`Không có dòng nào khớp ${locPhu.join(', ')} đang chọn.`}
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
                    d.raLoc === ''
                      ? 'Tờ này không có dòng nào.'
                      : `Sản phẩm này không có dòng nào ở ô “${RA_LOC_LABEL[d.raLoc]}”.`
                  }
                >
                  <button type="button" className="lk" onClick={() => d.setRaLoc('')}>
                    Xem tất cả {sp.soDong} dòng
                  </button>
                </HangRong>
              ))}
            {d.locSp.map(([ten, ds]) => {
              const loai = loaiCuaNhom(ten)
              return (
                <Fragment key={ten}>
                  <tr className="nh">
                    <td colSpan={COT}>
                      <span className="dinh">
                        {ten}
                        <span className="sl">{ghiNhom(d.demNhom.get(ten))}</span>
                        {/* Nhóm tên lạ không thuộc loại nào của định mức, và khung / gỗ
                          (Thống kê định hình trên lệnh): không có lối này. */}
                        {d.duocVeHoSo && !loai.startsWith('ten:') && laLoaiMua(loai) && (
                          <button
                            type="button"
                            className="lk pc"
                            aria-pressed={d.veHoSo === loai}
                            disabled={d.ban}
                            title={`Xem trước rồi cập nhật ${nhanLoai(loai)} của ${sp.code} vào định mức hồ sơ sản phẩm`}
                            onClick={() => d.moVeHoSo(loai)}
                          >
                            {VE_HS}
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                  {ds.map((r) => (
                    <DongBk
                      key={r.id}
                      r={r}
                      v={d.vtBy.get(r.vt)}
                      tienTo={d.tienTo}
                      dangChon={d.chon === r.id}
                      onChon={() => d.setChon(d.chon === r.id ? null : r.id)}
                    />
                  ))}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={COT}>
                <span className="dinh">
                  <b>{rows.length}</b>
                  {rows.length !== sp.soDong && ` / ${sp.soDong}`}
                  {' dòng'}
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}

function DongBk({
  r,
  v,
  tienTo,
  dangChon,
  onChon,
}: {
  r: VtlDong
  v: VtlVatTu | undefined
  tienTo: string
  dangChon: boolean
  onChon: () => void
}) {
  const ma = r.ma.filter((m) => !m.goiY)
  const goiY = r.ma.filter((m) => m.goiY)
  const dau = ma[0] ?? goiY[0] ?? null
  const quyDoi = cauQuyDoi(r)
  const sp = v ? [...new Set(v.phepTinh.map((p) => tenGonVtl(p.sp_ten, tienTo)))] : []
  // Câu hỏi chỉ còn là việc khi dòng chưa ai rà — cùng luật với ô lọc "Cần hỏi".
  const aiHoi =
    r.coHoi && !r.daRa
      ? [...new Set((v?.hoi ?? []).map((h) => h.ai).filter(Boolean))].join(' · ') ||
        'Có câu hỏi'
      : ''
  return (
    <tr className={lop('bam', dangChon && 'dc')} onClick={onChon}>
      <td className="g0">
        {r.daRa && (
          <span className="rv" title={['Đã rà', r.raBoi].filter(Boolean).join(' · ')}>
            ✓
          </span>
        )}
      </td>
      <td className="g2">
        <button type="button" className="lk ten" aria-expanded={dangChon} title={r.ten}>
          {r.ten}
        </button>
      </td>
      <td className="qc" title={r.quyCach ?? undefined}>
        {r.quyCach ?? ''}
      </td>
      <td className={lop('n', 'm', r.dm == null && 'z')}>{dmVtl(r.dm)}</td>
      <td className="c vg" title={r.dvt}>
        {r.dvt}
      </td>
      {ma.length > 0 ? (
        <td
          className="m mk"
          title={ma.map((m) => m.code + (m.spec ? ` (cỡ ${m.spec})` : '')).join(' + ')}
        >
          {ma[0].code}
          {ma.length > 1 && <span className="chung"> +{ma.length - 1}</span>}
        </td>
      ) : goiY.length > 0 ? (
        <td
          className="m mk"
          title={`≈ ${goiY.map((m) => m.code).join(', ')} (máy gợi ý, chưa ai chọn)`}
        >
          <span className="gy">≈ {goiY[0].code}</span>
        </td>
      ) : (
        <td className="m mk" title="Chưa gắn mã vật tư">
          <span className="z">—</span>
        </td>
      )}
      <td className="tdm" title={dau?.ten}>
        {dau?.ten ?? ''}
      </td>
      <td
        className={lop('qdo', 'vg', r.quyDoi == null && quyDoi.length > 0 && 'ngam')}
        title={
          r.quyDoi == null && quyDoi.length > 0
            ? 'Máy đang tính 1 : 1, chưa ai khai'
            : undefined
        }
      >
        {quyDoi.join(' · ')}
      </td>
      <td className="c ks" title={r.khongSo ?? undefined}>
        {r.khongSo ? 'không so' : ''}
      </td>
      <td className="c m" title={sp.length > 1 ? sp.join(' · ') : undefined}>
        {v && v.soSp > 1 ? `${v.soSp} SP` : ''}
      </td>
      <td className="hoi" title={aiHoi || undefined}>
        {aiHoi}
      </td>
    </tr>
  )
}
