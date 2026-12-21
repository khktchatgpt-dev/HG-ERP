'use client'

import { useEffect, useRef, useState } from 'react'
import { api, apiErrorText } from '@/lib/api'
import { chuThang, thangMacDinh } from '@/lib/gia-cong-thang'
import { tenDiemGon } from '@/lib/lam-ngoai'

/**
 * Hộp "Excel tháng…" của Sổ gia công (B4, bản vẽ FwvnF3ERcwu8R19AUf71qZ). Chọn tháng +
 * điểm, đếm trước bằng CÙNG route (`?dem=1`) để chặn TẠI CHỖ khi tháng trống — không
 * cho tải một file rỗng rồi mới biết.
 */

type Dem = { so_khoan: number; so_diem: number; thang_co_phieu: string | null }

const doiThang = (t: string, d: number) => {
  const [y, m] = t.split('-').map(Number)
  const i = y * 12 + (m - 1) + d
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`
}

export function XuatThang({
  today,
  diem,
  ghiHref,
}: {
  today: string
  diem: { id: string; label: string; is_active: boolean }[]
  ghiHref: string | null
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [thang, setThang] = useState(() => thangMacDinh(today))
  const [diemId, setDiemId] = useState('')
  const [dem, setDem] = useState<Dem | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [mo, setMo] = useState(false)
  const homNay = today.slice(0, 7)
  const qs = `thang=${thang}${diemId ? `&diem=${diemId}` : ''}`

  useEffect(() => {
    if (!mo) return
    let bo = false
    api<Dem>(`/api/dept/production/gia-cong/thang?${qs}&dem=1`)
      .then((d) => !bo && (setDem(d), setErr(null)))
      .catch((e) => !bo && setErr(apiErrorText(e)))
    return () => {
      bo = true
    }
  }, [mo, qs])

  const dong = () => {
    ref.current?.close()
    setMo(false)
  }
  const chon = (t: string) => {
    setDem(null)
    setThang(t)
  }
  const rong = dem?.so_khoan === 0
  const tenDiem = diemId
    ? tenDiemGon(diem.find((d) => d.id === diemId)?.label ?? '?')
    : null

  return (
    <>
      <button
        type="button"
        className="sx-btn"
        onClick={() => {
          ref.current?.showModal()
          setMo(true)
        }}
      >
        Excel tháng…
      </button>
      <dialog
        ref={ref}
        className="gc-xt"
        aria-labelledby="gc-xt-t"
        onClose={() => setMo(false)}
      >
        <div className="t" id="gc-xt-t">
          Xuất báo cáo gia công tháng
        </div>
        <div className="f">
          <span className="nh">Tháng</span>
          <span className="thang">
            <button
              type="button"
              className="sx-btn"
              aria-label="Tháng trước"
              onClick={() => chon(doiThang(thang, -1))}
            >
              ‹
            </button>
            <b className="num">{chuThang(thang)}</b>
            <button
              type="button"
              className="sx-btn"
              aria-label="Tháng sau"
              disabled={thang >= homNay}
              onClick={() => chon(doiThang(thang, 1))}
            >
              ›
            </button>
          </span>
          <label className="nh" htmlFor="gc-xt-d">
            Điểm
          </label>
          <select
            id="gc-xt-d"
            className="sx-in"
            value={diemId}
            onChange={(e) => {
              setDem(null)
              setDiemId(e.target.value)
            }}
          >
            <option value="">
              Tất cả điểm có số trong tháng{dem && !diemId ? ` (${dem.so_diem})` : ''}
            </option>
            {[...diem]
              .filter((d) => d.is_active || d.id === diemId)
              .sort((a, b) =>
                tenDiemGon(a.label).localeCompare(tenDiemGon(b.label), 'vi'),
              )
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {tenDiemGon(d.label)}
                </option>
              ))}
          </select>
          <span className="nh mut">File gồm</span>
          <span className="mut">
            Sheet <b>Tổng hợp</b> (mỗi điểm một dòng) + <b>một sheet mỗi điểm</b> theo
            khuôn giấy đang dùng
            {dem && dem.so_khoan > 0 ? ` · ${dem.so_khoan} khoản` : ''}
          </span>
        </div>
        {err && (
          <div className="why" role="alert">
            {err}
          </div>
        )}
        {rong && (
          <div className="why" role="status">
            Tháng {chuThang(thang)}
            {tenDiem ? ` điểm ${tenDiem}` : ''} chưa có phiếu gia công nào và không còn
            hàng từ tháng trước.{' '}
            {dem.thang_co_phieu && dem.thang_co_phieu !== thang && (
              <button
                type="button"
                className="lnk"
                onClick={() => chon(dem.thang_co_phieu!)}
              >
                Chọn {chuThang(dem.thang_co_phieu)}
              </button>
            )}
            {dem.thang_co_phieu && dem.thang_co_phieu !== thang && ghiHref && ' hoặc '}
            {ghiHref && (
              <a href={ghiHref} className="lnk">
                ghi phiếu
              </a>
            )}
          </div>
        )}
        <div className="ft">
          <button type="button" className="sx-btn" onClick={dong}>
            Đóng
          </button>
          {dem && !rong ? (
            <a
              className="sx-btn p"
              href={`/api/dept/production/gia-cong/thang?${qs}`}
              download
              onClick={() => setTimeout(dong, 300)}
            >
              ⤓ Tải Excel
            </a>
          ) : (
            <span className="sx-btn p" aria-disabled="true" role="button" tabIndex={0}>
              {dem || err ? '⤓ Tải Excel' : 'Đang đếm…'}
            </span>
          )}
        </div>
      </dialog>
    </>
  )
}
