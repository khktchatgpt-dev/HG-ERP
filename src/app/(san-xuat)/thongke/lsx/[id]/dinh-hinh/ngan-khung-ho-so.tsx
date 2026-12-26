'use client'

import { useState } from 'react'
import type { DinhHinhCtx } from './useDinhHinh'
import type { KhungHoSoCtx } from './useKhungHoSo'

const so = (n: number) => n.toLocaleString('vi-VN')

/**
 * Lối vào ở thanh chốt đáy, ngay cạnh ô "Khởi tạo hồ sơ SP". Còn thay đổi chưa lưu thì
 * không bấm được và nói luôn cách gỡ — máy chủ so bảng ĐÃ LƯU, không so bản đang gõ.
 */
export function LoiKhungHoSo({ k, d }: { k: KhungHoSoCtx; d: DinhHinhCtx }) {
  if (!k.coLoi || k.dangMo) return null
  if (d.dirty)
    return <span className="sx-kv-loi mut">Khung vào hồ sơ SP: lưu bảng trước</span>
  return (
    <button type="button" className="lnk sx-kv-loi" onClick={k.moXem}>
      Cập nhật khung vào hồ sơ SP ›
    </button>
  )
}

/**
 * TỜ XEM TRƯỚC — thay chỗ lưới chi tiết khi đang mở (bảng không có gì sửa dở nên lưới
 * không cần ở đó). Bày đúng thứ máy chủ sẽ ghi: dòng hồ sơ sẽ SỬA ô nào, dòng sẽ THÊM,
 * và dòng CHỈ HỒ SƠ CÓ — mặc định giữ, tick dòng nào thì mới bỏ dòng đó.
 */
export function NganKhungHoSo({ k }: { k: KhungHoSoCtx }) {
  const [xemKhop, setXemKhop] = useState(false)
  const { xem, mo } = k
  if (!mo) return null
  const sua = xem?.dong.filter((r) => r.kieu === 'doi') ?? []
  const them = xem?.dong.filter((r) => r.kieu === 'moi') ?? []
  const khop = xem?.dong.filter((r) => r.kieu === 'giu') ?? []
  const ban = k.ghi || k.tai

  return (
    <section className="sx-kv-to" aria-label={`Xem trước: khung của ${mo.ma} vào hồ sơ`}>
      <div className="sx-kv-h">
        <span>
          {/* Mã trên lệnh có thể là mã khách — nói rõ hồ sơ nào sẽ bị ghi. */}
          <b>
            Khung của {mo.ma} → định mức hồ sơ{' '}
            {xem && xem.sp.code !== mo.ma ? xem.sp.code : 'SP'}
          </b>{' '}
          <span className="mut">· xem trước, chưa ghi gì</span>
        </span>
        <span className="sp">
          {k.why && !xem?.chan && <span className="mut">{k.why}</span>}
          <button type="button" className="sx-btn" onClick={k.dongLai} disabled={k.ghi}>
            Đóng
          </button>
          {xem && !xem.chan && xem.duocGhi && (
            <button
              type="button"
              className="sx-btn p"
              onClick={k.capNhat}
              disabled={!!k.why || ban}
              aria-busy={k.ghi || undefined}
            >
              {k.ghi
                ? 'Đang cập nhật…'
                : k.bo.size > 0
                  ? `Cập nhật vào hồ sơ (bỏ ${k.bo.size} dòng)`
                  : 'Cập nhật vào hồ sơ'}
            </button>
          )}
        </span>
      </div>

      {k.loi && (
        <div className="sx-err" role="alert">
          {k.loi}
        </div>
      )}
      {k.tai && !xem && (
        <div className="sx-note">Đang so bảng chi tiết đã lưu với định mức hồ sơ…</div>
      )}

      {xem && (
        <>
          <div className="sx-fact sx-kv-so">
            <div>
              <span className="d">Sửa ô</span>
              <span className="v">
                {so(xem.dem.doi)} <small>dòng</small>
              </span>
            </div>
            <div>
              <span className="d">Thêm</span>
              <span className="v">
                {so(xem.dem.moi)} <small>dòng</small>
              </span>
            </div>
            <div>
              <span className="d">Đã khớp</span>
              <span className="v">{so(xem.dem.giu)}</span>
            </div>
            <div>
              <span className="d">Chỉ hồ sơ có</span>
              <span className={['v', k.bo.size > 0 && 'w'].filter(Boolean).join(' ')}>
                {so(xem.dem.chiHoSo)}
                {k.bo.size > 0 && <small> · bỏ {so(k.bo.size)}</small>}
              </span>
            </div>
            <div>
              <span className="t">
                {xem.dongLenh
                  ? `Bảng đã lưu của đợt ${xem.dongLenh.giao ?? '(chưa ghi ngày)'} · ${so(xem.dongLenh.sl)} ${mo.donVi}`
                  : 'Chưa có khung trên bảng chi tiết'}
              </span>
              <span className="s">
                {xem.banKhac > 0
                  ? `${xem.soBan} đợt cùng mã, ${xem.banKhac} đợt đang mang bản khung khác — Lưu bảng chi tiết để các đợt về một bản`
                  : xem.soBan > 1
                    ? `${xem.soBan} đợt cùng mã, cùng một bản khung`
                    : 'Chỉ khung — ngũ kim, bao bì, gỗ không đi đường này'}
              </span>
            </div>
          </div>

          {xem.chan && (
            <div className="sx-note stop">
              <b>Chưa cập nhật được</b>
              <span>{xem.chan}</span>
            </div>
          )}
          {xem.thieuSl > 0 && (
            <div className="sx-note">
              <b>{xem.thieuSl} dòng thêm chưa ghi số chi tiết / SP</b>
              <span>— vẫn thêm, ô số lượng ở hồ sơ để trống.</span>
            </div>
          )}

          <div className="sx-grid">
            <table className="sx-tb sx-kv">
              <colgroup>
                <col className="c-ck" />
                <col className="c-ten" />
                <col className="c-cum" />
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>
                    <span className="sr-only">Bỏ</span>
                  </th>
                  <th>Chi tiết</th>
                  <th className="cum">Cụm</th>
                  <th>Thay đổi ở hồ sơ</th>
                </tr>
              </thead>
              <tbody>
                {sua.length > 0 && (
                  <tr className="nh">
                    <td colSpan={4}>
                      Sửa {so(sua.length)} dòng đang có ở hồ sơ{' '}
                      <span className="mut">
                        — chỉ ô ghi dưới đây đổi, ô khác giữ nguyên
                      </span>
                    </td>
                  </tr>
                )}
                {sua.map((r, i) => (
                  <tr key={`s${i}`}>
                    <td />
                    <td className="ten">{r.ten}</td>
                    <td className="cum">{r.cum ?? <span className="empty">—</span>}</td>
                    <td>{r.doi.join(' · ')}</td>
                  </tr>
                ))}

                {them.length > 0 && (
                  <tr className="nh">
                    <td colSpan={4}>Thêm {so(them.length)} dòng hồ sơ chưa có</td>
                  </tr>
                )}
                {them.map((r, i) => (
                  <tr key={`t${i}`}>
                    <td />
                    <td className="ten">{r.ten}</td>
                    <td className="cum">{r.cum ?? <span className="empty">—</span>}</td>
                    <td>{r.doi.join(' · ')}</td>
                  </tr>
                ))}

                {xem.chiHoSo.length > 0 && (
                  <tr className="nh">
                    <td colSpan={4}>
                      Chỉ hồ sơ có {so(xem.chiHoSo.length)} dòng{' '}
                      <span className="mut">
                        — bảng chi tiết không có. Không tick thì giữ nguyên; tick dòng nào
                        thì bỏ dòng đó khỏi hồ sơ.
                      </span>
                    </td>
                  </tr>
                )}
                {xem.chiHoSo.map((r) => {
                  const bo = k.bo.has(r.id)
                  return (
                    <tr key={r.id} className={bo ? 'bo' : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          checked={bo}
                          disabled={!xem.duocGhi || !!xem.chan || ban}
                          onChange={() => k.doiBo(r.id)}
                          aria-label={`Bỏ dòng ${r.ten} khỏi hồ sơ`}
                        />
                      </td>
                      <td className="ten">{r.ten}</td>
                      <td className="cum">{r.cum ?? <span className="empty">—</span>}</td>
                      <td>
                        <span className="qc">
                          {r.quyCach}
                          {r.sl != null && ` · ${so(r.sl)} chi tiết / sản phẩm`}
                        </span>
                        {bo && <b className="stop"> · sẽ bỏ khỏi hồ sơ</b>}
                      </td>
                    </tr>
                  )
                })}

                {khop.length > 0 && (
                  <tr className="nh">
                    <td colSpan={4}>
                      Đã khớp {so(khop.length)} dòng{' '}
                      <span className="mut">— không đổi</span>{' '}
                      <button
                        type="button"
                        className="lnk"
                        onClick={() => setXemKhop((v) => !v)}
                        aria-expanded={xemKhop}
                      >
                        {xemKhop ? 'Ẩn' : 'Xem'}
                      </button>
                    </td>
                  </tr>
                )}
                {xemKhop &&
                  khop.map((r, i) => (
                    <tr key={`k${i}`} className="khop">
                      <td />
                      <td className="ten">{r.ten}</td>
                      <td className="cum">{r.cum ?? <span className="empty">—</span>}</td>
                      <td className="mut">khớp</td>
                    </tr>
                  ))}

                {xem.dong.length === 0 && xem.chiHoSo.length === 0 && (
                  <tr>
                    <td colSpan={4} className="mut">
                      Không có dòng khung nào ở cả hai phía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
