'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api, ApiError, apiErrorText } from '@/lib/api'
import type { XemVeHoSoKq } from '@/lib/bang-ke-ve-ho-so'
import { loaiCuaNhom, nhanLoai } from '@/lib/vat-tu-lenh-ho-so'
import { tenGonVtl } from '@/lib/vat-tu-theo-lenh'
import { duongHoSoSp, lop } from '../../vtl.shared'
import type { BangKeCtx } from './useBangKe'

/**
 * NGĂN CẬP NHẬT VÀO HỒ SƠ của trang BẢNG KÊ MUA (Phần 2 bước 2, 24/12/2026) — mở bằng
 * "Cập nhật vào hồ sơ ›" trên đầu một nhóm của tờ sản phẩm. Cùng chỗ với ngăn xem / sửa /
 * thêm (ngăn dưới lưới), nên lưới bảng kê vẫn nằm trên mắt người bấm.
 *
 * Việc của ngăn: bày TRƯỚC điều sẽ ghi vào định mức hồ sơ sản phẩm cho MỘT loại vật tư —
 * thêm dòng nào, sửa ô nào của dòng đang có — rồi mới có nút "Cập nhật". Bản xem trước do
 * máy chủ dựng (`GET …/ve-ho-so`, luật ở `lib/bang-ke-ve-ho-so`); lúc ghi gửi lại dấu vết
 * `phien` của bản đã xem, hai phía vừa có người sửa thì máy chủ từ chối và ngăn mời xem lại.
 *
 * Không xoá dòng nào của hồ sơ, không đụng bảng kê. Đang ghi thì nút nghỉ (chống gửi trùng).
 */

const DUONG = '/api/dept/supply/bang-ke-mua/ve-ho-so'
// Chuỗi, không phải chữ JSX: bản dựng làm rơi dấu cách đầu của khối chữ JSX nhiều dòng.
const DANG_TAI = 'Đang đối chiếu với định mức hồ sơ…'
const GIU_BK = 'Bảng kê mua giữ nguyên và vẫn là nguồn số cần của loại này.'
const KHONG_QUYEN =
  'Tài khoản này chưa được cấp quyền cập nhật định mức vào hồ sơ sản phẩm.'

const THU_TU = ['moi', 'doi', 'dien'] as const

type Tai =
  { buoc: 'tai' } | { buoc: 'loi'; chu: string } | { buoc: 'xong'; kq: XemVeHoSoKq }

export function NganHoSo({ d, loai }: { d: BangKeCtx; loai: string }) {
  const sp = d.spDang
  const spId = sp?.id ?? null
  const [tai, setTai] = useState<Tai>({ buoc: 'tai' })
  /** Tăng lên để đối chiếu lại (bấm "Xem lại" / "Thử lại"). */
  const [lan, setLan] = useState(0)
  const [dangGhi, setDangGhi] = useState(false)
  const [loi, setLoi] = useState<{ chu: string; nhe: boolean } | null>(null)

  useEffect(() => {
    if (!spId) return
    let bo = false
    api<XemVeHoSoKq>(`${DUONG}?product_id=${spId}&loai=${encodeURIComponent(loai)}`)
      .then((kq) => {
        if (!bo) setTai({ buoc: 'xong', kq })
      })
      .catch((e) => {
        if (!bo)
          setTai({
            buoc: 'loi',
            chu: apiErrorText(e, 'Không đối chiếu được với định mức hồ sơ.'),
          })
      })
    return () => {
      bo = true
    }
  }, [spId, loai, lan])

  if (!sp) return null
  const nhan = nhanLoai(loai)
  const kq = tai.buoc === 'xong' ? tai.kq : null
  const soDoi = kq ? kq.dem.moi + kq.dem.doi + kq.dem.dien : 0
  const chan = kq ? (kq.chan ?? (kq.duocGhi ? null : KHONG_QUYEN)) : null
  const duoc = !!kq && !chan && soDoi > 0
  /** Một loại có thể gồm vài nhóm của bảng kê (Bao bì = BAO BÌ, XỐP…). */
  const nhomCua = d.dsNhom.filter((x) => loaiCuaNhom(x) === loai)
  // Dòng thêm mới và dòng đổi số / mã đứng trước; dòng chỉ điền thêm chữ xuống dưới.
  const doiDs = kq ? THU_TU.flatMap((k) => kq.dong.filter((r) => r.kieu === k)) : []
  const ghiVao = kq
    ? [
        kq.nhieuMa > 0 && `${kq.nhieuMa} dòng nhiều mã`,
        kq.quyDoi > 0 && `${kq.quyDoi} dòng có quy đổi`,
      ].filter(Boolean)
    : []

  const xemLai = () => {
    setLoi(null)
    setTai({ buoc: 'tai' })
    setLan((n) => n + 1)
  }
  const ghi = async () => {
    if (!kq || !duoc || dangGhi) return
    setDangGhi(true)
    setLoi(null)
    try {
      const r = await api<{ added: number; updated: number }>(DUONG, {
        method: 'POST',
        body: { product_id: sp.id, loai, phien: kq.phien },
      })
      d.xongVeHoSo(
        `Đã cập nhật ${nhan} vào định mức hồ sơ · thêm ${r.added} dòng, sửa ${r.updated} dòng`,
      )
    } catch (e) {
      const cu = e instanceof ApiError && (e.code === 'DA_DOI' || e.code === 'DA_KHOP')
      setLoi({ chu: apiErrorText(e, 'Không cập nhật được, thử lại.'), nhe: cu })
      setDangGhi(false)
    }
  }

  return (
    <>
      <div className="v-cth">
        <b>Cập nhật vào hồ sơ</b>
        <span className="l" title={`${nhan} · ${sp.ten}`}>
          {`${nhan} · ${tenGonVtl(sp.ten, d.tienTo)}`}
        </span>
        <span className="day" />
        {duoc && (
          <button type="button" className="b chinh" disabled={dangGhi} onClick={ghi}>
            {dangGhi ? 'Đang cập nhật…' : 'Cập nhật'}
          </button>
        )}
        <button
          type="button"
          className={lop('b', !duoc && 'bg')}
          disabled={dangGhi}
          onClick={d.dongVeHoSo}
        >
          {duoc ? 'Huỷ' : 'Đóng ✕'}
        </button>
      </div>
      {loi ? (
        <div className={lop('v-chan', loi.nhe && 'nhe')} role="alert">
          <span>{loi.chu}</span>
          <button type="button" className="lk" onClick={xemLai}>
            Xem lại
          </button>
        </div>
      ) : tai.buoc === 'loi' ? (
        <div className="v-chan" role="alert">
          <span>{tai.chu}</span>
          <button type="button" className="lk" onClick={xemLai}>
            Thử lại
          </button>
        </div>
      ) : (
        chan && (
          <div className="v-chan nhe" role="alert">
            <span>{chan}</span>
            <Link className="lk" href={duongHoSoSp(sp.id)}>
              Hồ sơ sản phẩm ›
            </Link>
          </div>
        )
      )}
      <div className="v-ctw">
        {tai.buoc === 'tai' && (
          <div className="v-hsr" aria-live="polite">
            {DANG_TAI}
          </div>
        )}
        {kq && (
          <div className="v-ct hs">
            <div>
              <div className="cap">{`${kq.dong.length} dòng ${nhan} của bảng kê`}</div>
              <table className="kv">
                <tbody>
                  <tr>
                    <td>Thêm vào hồ sơ</td>
                    <td className="n m">{kq.dem.moi}</td>
                  </tr>
                  <tr>
                    <td>Đổi định mức, đơn vị, mã</td>
                    <td className="n m">{kq.dem.doi}</td>
                  </tr>
                  <tr>
                    <td>Điền thêm quy cách, ghi chú</td>
                    <td className="n m">{kq.dem.dien}</td>
                  </tr>
                  <tr>
                    <td>Đã khớp hồ sơ</td>
                    <td className="n m">{kq.dem.giu}</td>
                  </tr>
                </tbody>
              </table>
              {nhomCua.length > 1 && (
                <div className="ghi2">{`Gồm nhóm ${nhomCua.join(', ')}.`}</div>
              )}
              {kq.dem.chiHoSo > 0 && (
                <div className="ghi2" title={kq.chiHoSo.join(' · ')}>
                  {`${kq.dem.chiHoSo} dòng chỉ có ở hồ sơ: giữ nguyên.`}
                </div>
              )}
              {ghiVao.length > 0 && (
                <div className="ghi2">{`${ghiVao.join(', ')}: hồ sơ ghi vào ghi chú.`}</div>
              )}
              <div className="ghi2">{GIU_BK}</div>
            </div>
            <div>
              <div className="cap">Thay đổi ở hồ sơ</div>
              {doiDs.length === 0 ? (
                <div className="ghi2 sat">
                  {`Định mức ${nhan} ở hồ sơ đã khớp bảng kê mua. `}
                  <Link className="lk" href={duongHoSoSp(sp.id)}>
                    Hồ sơ sản phẩm ›
                  </Link>
                </div>
              ) : (
                <table className="v-hsd">
                  <tbody>
                    {doiDs.map((r, i) => (
                      <tr key={`${i}${r.ten}`}>
                        <td title={r.ten}>{r.ten}</td>
                        <td className={lop(r.kieu === 'dien' && 'l')}>
                          {r.kieu === 'moi'
                            ? ['thêm dòng', ...r.doi].join(' · ')
                            : r.doi.join(' · ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
