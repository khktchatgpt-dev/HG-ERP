'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { api, ApiError } from '@/lib/api'
import { ngay } from '@/lib/kho-hang-ve'
import { phieuCuaAnh } from '@/lib/anh-phieu-giao'
import { dungCotPhieu, soDongCuaPhieu } from '@/lib/kho-don-mua-trang'
import { Rong } from '../../_erp/khung'
import type { HangCuaDonData } from '../../nhap/tai-hang-cua-don'
import { LOAI_PHIEU, phieuHieuLuc, so } from './don-mua.shared'

/**
 * TAB PHIẾU KHO (B2, 07/12/2026, bản vẽ M2): lịch sử nhận của cả đơn, mới nhất
 * ở trên. Thêm Số phiếu NCC ("chưa ghi" xám — số NCC vẫn tuỳ chọn, Q4), Ảnh phiếu
 * giao (tên tệp mở đầu bằng mã phiếu), Người ghi, Xem · In.
 */
export function PhieuKho({
  data,
  today,
  onXemDong,
}: {
  data: HangCuaDonData
  today: string
  onXemDong: () => void
}) {
  const { po, docs, anh } = data
  const [loi, setLoi] = useState<string | null>(null)
  const soDong = useMemo(
    () =>
      soDongCuaPhieu(
        dungCotPhieu(data.batches ?? [], data.khu_cho_vao ?? {}, phieuHieuLuc(docs)),
      ),
    [data.batches, data.khu_cho_vao, docs],
  )
  const anhTheoPhieu = useMemo(() => {
    const m = new Map<string, { id: string; filename: string }[]>()
    for (const a of anh ?? []) {
      const code = phieuCuaAnh(a.filename)
      if (code) m.set(code, [...(m.get(code) ?? []), a])
    }
    return m
  }, [anh])
  const anhLe = (anh ?? []).filter((a) => !phieuCuaAnh(a.filename))

  if (docs.length === 0)
    return (
      <Rong
        tieuDe={`${po.code} chưa có phiếu nhập nào`}
        lyDo="Chưa có hàng của đơn này về kho."
        tiep={
          <button type="button" className="kh-btn" onClick={onXemDong}>
            Xem dòng hàng
          </button>
        }
      />
    )

  // Mở ảnh: mở tab TRƯỚC khi chờ URL ký — chờ xong mới mở thì trình duyệt chặn popup.
  const moAnh = async (id: string) => {
    setLoi(null)
    const w = window.open('', '_blank')
    try {
      const { url } = await api<{ url: string }>(`/api/files/${id}`)
      if (w) w.location.href = url
      else window.location.assign(url)
    } catch (e) {
      w?.close()
      setLoi(e instanceof ApiError ? e.message : 'Không mở được ảnh')
    }
  }

  const phieuNhap = docs.filter((d) => d.kind === 'receipt' && !d.reversed_by).length
  const ds = [...docs].sort(
    (a, b) => b.at.localeCompare(a.at) || b.code.localeCompare(a.code),
  )

  return (
    <div className="kh-grid">
      {loi && (
        <div className="kh-note" role="alert">
          <span className="tag">Lỗi</span>
          <span>{loi}</span>
        </div>
      )}
      <table className="kh-tb" aria-label={`Phiếu của ${po.code}`}>
        <colgroup>
          <col style={{ width: 70 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 132 }} />
          <col style={{ width: 80 }} />
          <col style={{ width: 120 }} />
          <col />
          <col style={{ width: 84 }} />
        </colgroup>
        <thead>
          <tr>
            <th className="r">Ngày</th>
            <th>Phiếu</th>
            <th>Loại</th>
            <th>Số phiếu NCC</th>
            <th>Ảnh phiếu giao</th>
            <th className="r">Số dòng</th>
            <th className="r" title="Chỉ cộng khi các dòng cùng ĐVT">
              Tổng
            </th>
            <th>Người ghi</th>
            <th aria-label="Thao tác" />
          </tr>
        </thead>
        <tbody>
          {ds.map((d) => {
            const anhD = anhTheoPhieu.get(d.code) ?? []
            const am = d.kind === 'return'
            const units = d.units ?? []
            return (
              <tr key={d.doc_id}>
                <td className="r kh-num">{ngay(d.at, today)}</td>
                <td>
                  <Link
                    href={`/warehouse/phieu/${d.doc_id}`}
                    className="kh-ma kd-pnk-lnk"
                  >
                    {d.code}
                  </Link>
                </td>
                <td
                  className={am ? 'kh-warn' : 'kh-mut'}
                  title={d.reversed_by ? `Đã đảo bằng ${d.reversed_by}` : undefined}
                >
                  {d.code.startsWith('DCK') ? 'Mở khoá' : (LOAI_PHIEU[d.kind] ?? d.kind)}
                  {d.reversed_by && ` · đã đảo (${d.reversed_by})`}
                </td>
                <td className="kh-num">
                  {d.so_ncc ?? <span className="kh-empty">chưa ghi</span>}
                </td>
                <td>
                  {anhD.length === 0 ? (
                    <span className="kh-empty">—</span>
                  ) : (
                    anhD.map((a, i) => (
                      <button
                        key={a.id}
                        type="button"
                        className="kh-lnk dm-anh"
                        title={a.filename}
                        onClick={() => void moAnh(a.id)}
                      >
                        {anhD.length === 1 ? 'Xem ảnh' : `ảnh ${i + 1}`}
                      </button>
                    ))
                  )}
                </td>
                <td className="r kh-num">
                  {soDong.get(d.doc_id) ?? <span className="kh-empty">—</span>}
                </td>
                <td
                  className="r kh-num kh-mut"
                  title={
                    units.length > 1
                      ? `${so(d.qty_total)} — cộng lẫn ${units.join(', ')}`
                      : undefined
                  }
                >
                  {units.length > 1
                    ? `${units.length} ĐVT`
                    : `${am ? '−' : ''}${so(d.qty_total)}${units[0] ? ` ${units[0]}` : ''}`}
                </td>
                <td>{d.nguoi_lap ?? <span className="kh-empty">—</span>}</td>
                <td>
                  <Link href={`/warehouse/phieu/${d.doc_id}`} className="kh-lnk">
                    Xem
                  </Link>
                  {' · '}
                  <a
                    href={`/print/warehouse/${d.doc_id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="kh-lnk"
                  >
                    In
                  </a>
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={9}>
              {docs.length} phiếu · {phieuNhap} phiếu nhập còn hiệu lực · mới nhất ở trên
              · gồm phiếu nhập, trả NCC, phiếu đảo, mở khoá khu chờ · “Tổng” chỉ cộng khi
              các dòng cùng ĐVT
              {anhLe.length > 0 &&
                ` · ${anhLe.length} ảnh phiếu giao chưa gắn phiếu (xem ở Cung ứng)`}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
