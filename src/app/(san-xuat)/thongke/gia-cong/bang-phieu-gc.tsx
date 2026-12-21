'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ONgay } from '@/app/(workspace)/production/_erp/o-ngay'
import { tenDiemGon } from '@/lib/lam-ngoai'
import { useRouterBao } from '@/lib/tai-trang'
import { dm, dmy, fmt, phieuHref, type SoPayload } from './gia-cong.shared'
import { TenDiem, tenDuTheoId } from './ten-diem'

/** Nhãn loại NGẮN cho cột hẹp (UX vòng 1 U3); kiểu chuyển viết tắt, đủ chữ ở title. */
const LOAI_NGAN: Record<string, string> = { giao: 'Giao', nhan: 'Nhận', chuyen: 'Chuyển' }
const KIEU_NGAN: Record<string, string> = { lam_xong: 'xong', nguyen_trang: 'nguyên' }
const KIEU_DU: Record<string, string> = {
  lam_xong: 'làm xong (cộng sản lượng khoảng)',
  nguyen_trang: 'nguyên trạng (chỉ dời hàng)',
}

/**
 * Tab "Phiếu đã ghi" — một phiếu một hàng, bấm hàng mở trang phiếu PGC. UX vòng 1 U3:
 * ngày ngắn (năm ở title), loại ngắn, nội dung xuống tối đa hai dòng, tên điểm gọn, lọc
 * Loại · Điểm · Kỳ tại trình duyệt trên 92 ngày đã tải (chân bảng đếm SAU lọc).
 */
export function BangPhieuGc({ data }: { data: SoPayload }) {
  const router = useRouterBao()
  const du = tenDuTheoId(data.diem)
  const [loai, setLoai] = useState('')
  const [diem, setDiem] = useState('')
  const [tu, setTu] = useState('')
  const [den, setDen] = useState('')
  const dsDiem = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of data.phieu) {
      m.set(p.supplier_id, p.supplier_name)
      if (p.to_supplier_id && p.to_supplier_name)
        m.set(p.to_supplier_id, p.to_supplier_name)
    }
    return [...m].sort((a, b) => tenDiemGon(a[1]).localeCompare(tenDiemGon(b[1]), 'vi'))
  }, [data.phieu])
  const ds = data.phieu.filter(
    (p) =>
      (!loai || p.kind === loai) &&
      (!diem || p.supplier_id === diem || p.to_supplier_id === diem) &&
      (!tu || p.entry_date >= tu) &&
      (!den || p.entry_date <= den),
  )
  const coLoc = !!(loai || diem || tu || den)
  return (
    <>
      <div className="sx-hc">
        <label className="c">
          Loại
          <select
            value={loai}
            onChange={(e) => setLoai(e.target.value)}
            aria-label="Lọc loại phiếu"
          >
            <option value="">tất cả</option>
            <option value="giao">Giao đi</option>
            <option value="nhan">Nhận về</option>
            <option value="chuyen">Chuyển điểm</option>
          </select>
        </label>
        <label className="c">
          Điểm
          <select
            value={diem}
            onChange={(e) => setDiem(e.target.value)}
            aria-label="Lọc điểm"
            style={{ maxWidth: 220 }}
          >
            <option value="">tất cả</option>
            {dsDiem.map(([id, ten]) => (
              <option key={id} value={id}>
                {tenDiemGon(ten)}
              </option>
            ))}
          </select>
        </label>
        <label className="c">
          Từ
          <ONgay value={tu} max={den || data.today} onChange={setTu} label="Từ ngày" />
        </label>
        <label className="c">
          đến
          <ONgay
            value={den}
            min={tu || undefined}
            max={data.today}
            onChange={setDen}
            label="Đến ngày"
          />
        </label>
        {coLoc && (
          <button
            type="button"
            className="lnk"
            onClick={() => {
              setLoai('')
              setDiem('')
              setTu('')
              setDen('')
            }}
          >
            Bỏ lọc
          </button>
        )}
        <span className="mut">Trong 92 ngày gần nhất</span>
      </div>
      <div className="sx-grid">
        <table className="sx-tb" style={{ minWidth: 960 }}>
          <colgroup>
            <col style={{ width: 124 }} />
            <col style={{ width: 58 }} />
            <col style={{ width: 128 }} />
            <col style={{ width: 230 }} />
            <col />
            <col style={{ width: 60 }} />
            <col style={{ width: 84 }} />
            <col style={{ width: 70 }} />
            <col style={{ width: 120 }} />
          </colgroup>
          <thead>
            <tr>
              <th>Số phiếu</th>
              <th>Ngày</th>
              <th>Loại</th>
              <th>Điểm</th>
              <th>Nội dung</th>
              <th className="r">Dòng</th>
              <th className="r">Số</th>
              <th className="r" title="Lỗi về · trả nguyên (B3)">
                Lỗi · trả
              </th>
              <th>Người ghi</th>
            </tr>
          </thead>
          <tbody>
            {ds.length === 0 && (
              <tr>
                <td colSpan={9} className="mut o-rong">
                  {data.phieu.length === 0 ? (
                    <>
                      <b>Chưa có phiếu gia công nào trong 92 ngày.</b> Bấm &ldquo;Ghi nhận
                      về&rdquo; hoặc &ldquo;Giao đi&rdquo; ở góc phải để ghi phiếu đầu.
                    </>
                  ) : (
                    <>
                      <b>Không phiếu nào khớp bộ lọc.</b> Bấm &ldquo;Bỏ lọc&rdquo; ở dải
                      trên.
                    </>
                  )}
                </td>
              </tr>
            )}
            {ds.map((p) => (
              <tr
                key={p.id}
                className="d"
                style={{ cursor: 'pointer' }}
                onClick={() => router.push(phieuHref(p.doc_no))}
              >
                <td>
                  <Link
                    className="lnk ma"
                    href={phieuHref(p.doc_no)}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {p.doc_no}
                  </Link>
                </td>
                <td className="num" title={dmy(p.entry_date)}>
                  {dm(p.entry_date)}
                </td>
                <td
                  title={
                    p.move_kind ? `Chuyển điểm · ${KIEU_DU[p.move_kind]}` : undefined
                  }
                >
                  {LOAI_NGAN[p.kind] ?? p.kind}
                  {p.move_kind && (
                    <span className="mut"> · {KIEU_NGAN[p.move_kind]}</span>
                  )}
                </td>
                <td>
                  <TenDiem ten={p.supplier_name} du={du(p.supplier_id)} />
                  {p.to_supplier_name && (
                    <>
                      {' '}
                      → <TenDiem ten={p.to_supplier_name} du={du(p.to_supplier_id)} />
                    </>
                  )}
                </td>
                <td className="gc-nd" title={p.noi_dung}>
                  <div>
                    <span className="mut">{p.lenh.join(', ')}</span> · {p.noi_dung}
                  </div>
                </td>
                <td className="r num">{p.so_dong}</td>
                <td className="r num">{fmt(p.tong)}</td>
                <td className="r num">
                  {p.loi_ve || p.tra_nguyen ? (
                    [p.loi_ve, p.tra_nguyen].map(fmt).join(' · ')
                  ) : (
                    <span className="empty">—</span>
                  )}
                </td>
                <td>{p.created_by_name ?? ''}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={9}>
                {ds.length}
                {coLoc && ` / ${data.phieu.length}`} phiếu{' '}
                <span className="mut">
                  · cột Số = giao (phiếu giao), đạt (phiếu nhận), B ký nhận (chuyển) —
                  không cộng dọc
                </span>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  )
}
