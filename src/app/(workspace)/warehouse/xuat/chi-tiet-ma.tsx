'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn, todayVn } from '@/lib/date-vn'
import { cauDonVi, type DonViKhac } from '@/lib/don-vi-khac'
import type { BienDongGanDay, StockByBin } from '@/modules/dept/warehouse/stock.repo'
import { gopPhieu } from '../ton/khung-ma'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const TT: Record<string, string> = { qc: 'chờ kiểm', blocked: 'khoá' }
type ChiTiet = { ke: StockByBin[]; bienDong: BienDongGanDay[] }

/**
 * THÔNG TIN MÃ MỞ DƯỚI DÒNG phiếu xuất (bản vẽ 09/12/2026, Q1) — thay ngăn phải 300px
 * của bản 05/12: ngăn đó bóp cột Tên vật tư còn 24px ở 1280. Ba cột: tồn theo kệ · phiếu
 * gần nhất · đơn vị đã khai. Chỉ ĐỌC — nguồn `stock/[materialId]`, cùng Tồn kho.
 */
export function ChiTietMa({
  id,
  code,
  unit,
  ds,
}: {
  id: string
  code: string
  unit: string
  ds: DonViKhac[]
}) {
  const [d, setD] = useState<ChiTiet | null>(null)
  const [loi, setLoi] = useState<string | null>(null)
  useEffect(() => {
    let huy = false
    Promise.resolve(api<ChiTiet>(`/api/dept/warehouse/stock/${id}`))
      .then((x) => !huy && setD({ ke: x?.ke ?? [], bienDong: x?.bienDong ?? [] }))
      .catch((e) => !huy && setLoi(apiErrorText(e, 'Không tải được chi tiết mã')))
    return () => {
      huy = true
    }
  }, [id])

  const ma = encodeURIComponent(code)
  const cho = loi ? <span className="kh-stop">{loi}</span> : <span className="kh-mut">Đang tải…</span> // prettier-ignore
  return (
    <div className="kh-exp" aria-label={`Thông tin ${code}`}>
      <div>
        <h4>Tồn theo kệ · {unit}</h4>
        {!d ? (
          cho
        ) : d.ke.length === 0 ? (
          <span className="kh-mut">Không còn hàng ở kệ nào.</span> // prettier-ignore
        ) : (
          d.ke.map((k, i) => (
            <div key={i} className="ln">
              <span className={k.bin_code ? undefined : 'kh-mut'}>
                {k.bin_code ?? (k.qty < 0 ? 'xuất chưa ghi kệ' : 'chưa xếp kệ')}
              </span>
              {k.stock_status !== 'ok' && (
                <span className={k.stock_status === 'qc' ? 'kh-warn' : 'kh-stop'}>
                  {TT[k.stock_status] ?? k.stock_status}
                </span>
              )}
              <span>{fmt(k.qty)}</span>
            </div>
          ))
        )}
      </div>
      <div>
        <h4>Gần nhất</h4>
        {!d ? (
          cho
        ) : gopPhieu(d.bienDong).length === 0 ? (
          <span className="kh-mut">Chưa có phiếu nào ghi mã này.</span> // prettier-ignore
        ) : (
          gopPhieu(d.bienDong).map((m) => (
            <div key={m.id} className="ln">
              <span className="kh-num kh-mut">
                {isoToVn(todayVn(new Date(m.created_at))).slice(0, 5)}
              </span>
              {m.doc_id && m.doc_code ? (
                <Link
                  href={`/warehouse/phieu/${m.doc_id}`}
                  className="kh-lnk"
                  target="_blank"
                >
                  {m.doc_code}
                </Link>
              ) : (
                <span className="kh-mut">{m.reason_code ?? 'phiếu cũ'}</span>
              )}
              <span className={m.direction === 'in' ? 'kh-ok' : 'kh-stop'}>
                {m.direction === 'in' ? '+' : '−'}
                {fmt(m.qty)}
              </span>
            </div>
          ))
        )}
      </div>
      <div>
        <h4>Đơn vị khác</h4>
        {ds.length === 0 ? (
          <span className="kh-mut">Chưa khai — xuất theo {unit}.</span>
        ) : (
          ds.map((u) => (
            <div key={u.unit} className="ln">
              <span>{cauDonVi(u, unit)}</span>
            </div>
          ))
        )}
        <div className="ln" style={{ marginTop: 4 }}>
          <Link href={`/warehouse/ton?q=${ma}`} className="kh-lnk" target="_blank">
            Cập nhật số thực tế ›
          </Link>
          <Link
            href={`/warehouse/vat-tu?ro=all&q=${ma}`}
            className="kh-lnk"
            target="_blank"
          >
            Thông tin vật tư ›
          </Link>
        </div>
      </div>
    </div>
  )
}
