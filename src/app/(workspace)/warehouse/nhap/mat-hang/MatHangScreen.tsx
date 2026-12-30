'use client'

import '../../don-hang/don-hang.css'
import './mat-hang.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useRouterBao } from '@/lib/tai-trang'
import { useBeRong } from '@/lib/use-be-rong'
import { ngay, ngayBatThuong, soNgayToi } from '@/lib/kho-hang-ve'
import { tenNccGon } from '@/lib/theo-doi-loc'
import {
  KHOA_URL_MON,
  URL_MON_CHO,
  soDonCuaMon,
  timMon,
  type MonCho,
} from '@/lib/kho-mon-cho'
import { DauTrang, KhoKhung, Rong, ThanhLoc, ThanhTT } from '../../_erp/khung'
import { donDongHref } from '../../don-hang/don-hang.shared'
import { TimMoiDon } from '../../don-mua/tim-moi-don'
import { CachXem } from '../cach-xem'

const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/**
 * NHẬN HÀNG THEO MẶT HÀNG — khuôn C. Một dòng = một món còn chờ; bấm dòng mở đúng
 * đơn với món đó tô sáng (nhận hàng ở trang đơn — quyết định 03/12/2026).
 */
export function MatHangScreen({
  mons,
  today,
  truncatedAt,
}: {
  mons: MonCho[]
  today: string
  truncatedAt: number | null
}) {
  const router = useRouterBao()
  // Ô tìm + NCC nằm trên URL: Back từ trang đơn về đúng kết quả vừa tìm (đọc ở
  // trình duyệt, không qua prop server — xem `SoDonMuaScreen`).
  const sp = useSearchParams()
  const [q, setQ] = useState(() => sp.get('q')?.slice(0, 80) ?? '')
  const [ncc, setNcc] = useState(() => sp.get('ncc') ?? '')
  const s = new URLSearchParams()
  if (q.trim()) s.set('q', q.trim())
  if (ncc) s.set('ncc', ncc)
  const url = s.size ? `${URL_MON_CHO}?${s}` : URL_MON_CHO
  useEffect(() => {
    if (location.pathname + location.search !== url) history.replaceState(null, '', url)
    try {
      sessionStorage.setItem(KHOA_URL_MON, url)
    } catch {
      // trình duyệt chặn lưu — link quay lại về danh sách trống
    }
  }, [url])

  const khung = useRef<HTMLDivElement>(null)
  const beRong = useBeRong(khung, 1400)
  const hep = beRong < 1180
  const dien = beRong < 600

  const soDon = useMemo(() => soDonCuaMon(mons), [mons])
  const ds = useMemo(() => timMon(mons, q, ncc), [mons, q, ncc])
  // Số trong ô chọn NCC đếm trên tập đã lọc theo ô tìm.
  const nccs = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of timMon(mons, q)) m.set(x.ncc, (m.get(x.ncc) ?? 0) + 1)
    if (ncc && !m.has(ncc)) m.set(ncc, 0)
    return [...m].sort((a, b) => tenNccGon(a[0]).localeCompare(tenNccGon(b[0]), 'vi'))
  }, [mons, q, ncc])
  const donHien = new Set(ds.map((m) => m.po_id)).size
  const boLoc = () => {
    setQ('')
    setNcc('')
  }
  const href = (m: MonCho) => donDongHref(m.po_id, m.id, true)
  const mo = (m: MonCho) => router.push(href(m))

  const hen = (m: MonCho) => {
    if (!m.hen) return <span className="kh-warn">chưa hẹn</span>
    const tre = ngayBatThuong(m.hen, today) ? 0 : -soNgayToi(m.hen, today)
    return (
      <>
        <span className={tre > 0 ? 'kh-stop' : undefined}>{ngay(m.hen, today)}</span>
        {tre > 0 && <span className="dh-phu mh-tre">trễ {tre} ngày</span>}
      </>
    )
  }
  const nhieu = (m: MonCho) =>
    soDon(m) > 1 && (
      <span
        className="kh-tag warn mh-nhieu"
        title="Nhà cung cấp này còn nợ mã này ở nhiều đơn — xem hẹn và số lượng để chọn đúng đơn"
      >
        ở {soDon(m)} đơn
      </span>
    )

  return (
    <KhoKhung label="Nhận hàng theo mặt hàng">
      <DauTrang
        title="Nhận hàng"
        ctx={
          <>
            <b>{mons.length}</b> món còn chờ về
          </>
        }
      />
      <CachXem dang="mon" />
      <ThanhLoc>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="mh-tim"
          placeholder="Tên hàng, nhà cung cấp, quy cách, ghi chú…"
          aria-label="Tìm theo tên hàng, nhà cung cấp, quy cách, ghi chú, mã vật tư hoặc số đơn"
        />
        <select
          value={ncc}
          className={ncc ? 'on' : undefined}
          onChange={(e) => setNcc(e.target.value)}
          aria-label="Nhà cung cấp"
          style={{ maxWidth: 240 }}
        >
          <option value="">Mọi nhà cung cấp ({nccs.length})</option>
          {nccs.map(([ten, n]) => (
            <option key={ten} value={ten}>
              {tenNccGon(ten)} ({n})
            </option>
          ))}
        </select>
        {(q.trim() || ncc) && (
          <button type="button" className="clr" onClick={boLoc}>
            Bỏ lọc
          </button>
        )}
      </ThanhLoc>

      {truncatedAt != null && (
        <div className="kh-note">
          <span className="tag">Cắt đuôi</span>
          <span>
            Sổ đơn chạm trần <b>{truncatedAt} đơn</b> khi nạp, danh sách có thể thiếu món.
          </span>
        </div>
      )}

      <div ref={khung} style={{ height: 0, width: '100%' }} aria-hidden />
      {ds.length === 0 ? (
        <Rong
          tieuDe={
            mons.length === 0 ? 'Không còn món nào chờ về' : 'Không có món nào khớp'
          }
          lyDo={
            mons.length === 0
              ? 'Mọi đơn đã duyệt đều đã nhận đủ hoặc đã chốt thiếu.'
              : 'Thử gõ ít chữ hơn, hoặc chỉ gõ tên nhà cung cấp. Ở đây không có món đã nhận đủ, đơn chưa duyệt và hàng theo mã sản phẩm (gỗ…).'
          }
          tiep={
            <>
              {mons.length > 0 && (
                <button type="button" className="kh-btn p" onClick={boLoc}>
                  Xem cả {mons.length} món
                </button>
              )}
              <TimMoiDon q={q} className="kh-btn" />
              <Link href="/warehouse/nhap/ngoai-don" className="kh-btn">
                Nhận không theo đơn
              </Link>
            </>
          }
        />
      ) : dien ? (
        <div className="kh-pl" aria-label="Món còn chờ về">
          {ds.map((m) => (
            <button key={m.id} type="button" className="kh-pl-row" onClick={() => mo(m)}>
              <span style={{ minWidth: 0 }}>
                <b>{m.ten}</b> {nhieu(m)}
                {m.quy_cach && <span className="s mh-khoi">{m.quy_cach}</span>}
                <span className="s mh-khoi">{tenNccGon(m.ncc)}</span>
                {m.ghi_chu && <span className="s mh-khoi">{m.ghi_chu}</span>}
              </span>
              <span className="r">
                <b className="kh-num mh-khoi">
                  {so(m.con)} {m.dvt}
                </b>
                <span className="mh-khoi">{hen(m)}</span>
                <span className="kh-ma">{m.po_code} ›</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="kh-grid">
          <table className="kh-tb" aria-label="Món còn chờ về">
            <colgroup>
              <col style={{ width: hep ? 150 : 200 }} />
              <col />
              <col style={{ width: hep ? 200 : 210 }} />
              {!hep && <col style={{ width: 210 }} />}
              <col style={{ width: 112 }} />
              <col style={{ width: 106 }} />
              <col style={{ width: 128 }} />
            </colgroup>
            <thead>
              <tr>
                <th>Nhà cung cấp</th>
                <th>Mặt hàng</th>
                <th>{hep ? 'Quy cách · ghi chú' : 'Quy cách'}</th>
                {!hep && <th>Ghi chú</th>}
                <th className="r">Còn chờ</th>
                <th>Hẹn giao</th>
                <th>Đơn</th>
              </tr>
            </thead>
            <tbody>
              {ds.map((m) => (
                <tr key={m.id} className="d" onClick={() => mo(m)}>
                  <td title={m.ncc}>{tenNccGon(m.ncc)}</td>
                  <td title={m.ten}>
                    {nhieu(m)}
                    {m.ten}
                    <span className="dh-phu kh-ma">{m.ma}</span>
                  </td>
                  <td title={m.quy_cach ?? undefined}>
                    {m.quy_cach ?? <span className="kh-empty">—</span>}
                    {hep && m.ghi_chu && (
                      <span className="dh-phu" title={m.ghi_chu}>
                        {m.ghi_chu}
                      </span>
                    )}
                  </td>
                  {!hep && (
                    <td className="kh-mut" title={m.ghi_chu ?? undefined}>
                      {m.ghi_chu}
                    </td>
                  )}
                  <td className="r kh-num">
                    <b>{so(m.con)}</b> <span className="kh-mut">{m.dvt}</span>
                  </td>
                  <td className="kh-num">{hen(m)}</td>
                  <td>
                    {/* Link thật: bàn phím tới được, mở được thẻ mới. */}
                    <Link
                      href={href(m)}
                      className="kh-lnk"
                      aria-label={`Mở ${m.po_code}, món ${m.ten}`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {m.po_code}
                    </Link>
                    {m.cho_xac_nhan && (
                      <span
                        className="dh-phu"
                        title="Đơn đã duyệt, Cung ứng chưa ghi nhà cung cấp xác nhận. Hàng đã về thì vẫn nhận được."
                      >
                        NCC chưa xác nhận
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ThanhTT
        left="Bấm một món để mở đúng đơn, rồi bấm Nhận hàng ở đó"
        right={
          <b>
            {ds.length} / {mons.length} món · {donHien} đơn
          </b>
        }
      />
    </KhoKhung>
  )
}
