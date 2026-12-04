'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn, todayVn } from '@/lib/date-vn'
import type { BienDongGanDay, StockByBin } from '@/modules/dept/warehouse/stock.repo'
import { gopPhieu } from '../ton/khung-ma'
import { HopThoai } from './o-nhap'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

const TT: Record<string, string> = { qc: 'chờ kiểm', blocked: 'khoá' }

type ChiTiet = { ke: StockByBin[]; bienDong: BienDongGanDay[] }

/**
 * TRA NHANH MỘT MÃ ngay tại dòng phiếu (05/12/2026, Kho: "lập phiếu mà muốn kiểm
 * tra thông tin / số tồn không phải vào danh mục vật tư"). Chỉ ĐỌC — cùng nguồn
 * với khung mã của Tồn kho (`stock/[materialId]`: tồn theo kệ × tình trạng + biến
 * động gần nhất). Sửa tồn / giá / thông tin vẫn đi các màn có quyền và vòng duyệt
 * của chúng; hộp chỉ chỉ đường tới đó cho đúng mã.
 */
function TraNhanh({
  vt,
  onClose,
}: {
  vt: { id: string; code: string; name: string; unit: string; qty_ok: number | null }
  onClose: () => void
}) {
  const [d, setD] = useState<ChiTiet | null>(null)
  const [loi, setLoi] = useState<string | null>(null)
  useEffect(() => {
    let huy = false
    api<ChiTiet>(`/api/dept/warehouse/stock/${vt.id}`)
      .then((x) => !huy && setD(x))
      .catch((e) => !huy && setLoi(apiErrorText(e, 'Không tải được chi tiết mã')))
    return () => {
      huy = true
    }
  }, [vt.id])

  // Màn không mang sẵn tồn (nhập theo đơn, hoàn kho) thì lấy từ tồn theo kệ vừa tải.
  const tonOk =
    vt.qty_ok ??
    (d
      ? d.ke.filter((k) => k.stock_status === 'ok').reduce((a, k) => a + k.qty, 0)
      : null)
  const ma = encodeURIComponent(vt.code)
  const bd = d ? gopPhieu(d.bienDong) : []
  return (
    <HopThoai
      title={`${vt.code} · ${vt.name}`}
      subtitle="Tra nhanh — chỉ xem"
      onClose={onClose}
      width={460}
      footer={
        <>
          <Link href={`/warehouse/ton?q=${ma}`} className="kh-btn" target="_blank">
            Tồn kho · cập nhật số thực tế
          </Link>
          <Link
            href={`/warehouse/vat-tu?ro=all&q=${ma}`}
            className="kh-btn"
            target="_blank"
          >
            Thông tin vật tư
          </Link>
        </>
      }
    >
      <p style={{ margin: '0 0 8px' }}>
        Tồn dùng được:{' '}
        <b className="kh-num">
          {tonOk == null ? '?' : fmt(tonOk)} {vt.unit}
        </b>
      </p>
      <h4 style={{ margin: '8px 0 4px' }}>Tồn theo kệ</h4>
      {loi ? (
        <span className="kh-stop">{loi}</span>
      ) : !d ? (
        <span className="kh-mut">Đang tải…</span>
      ) : d.ke.length === 0 ? (
        <span className="kh-mut">Không còn hàng ở kệ nào.</span>
      ) : (
        d.ke.map((k, i) => (
          <div key={i} className="ln" style={{ display: 'flex', gap: 8 }}>
            <span style={{ flex: 1 }} className={k.bin_code ? undefined : 'kh-mut'}>
              {k.bin_code ?? (k.qty < 0 ? 'xuất chưa ghi kệ' : 'chưa xếp kệ')}
            </span>
            {k.stock_status !== 'ok' && (
              <span className={k.stock_status === 'qc' ? 'kh-warn' : 'kh-stop'}>
                {TT[k.stock_status] ?? k.stock_status}
              </span>
            )}
            <span className="kh-num">{fmt(k.qty)}</span>
          </div>
        ))
      )}
      <h4 style={{ margin: '12px 0 4px' }}>Biến động gần nhất</h4>
      {loi ? null : !d ? (
        <span className="kh-mut">Đang tải…</span>
      ) : bd.length === 0 ? (
        <span className="kh-mut">Chưa có phiếu nào ghi mã này.</span>
      ) : (
        bd.map((m) => (
          <div key={m.id} className="ln" style={{ display: 'flex', gap: 8 }}>
            <span className="kh-num kh-mut">
              {isoToVn(todayVn(new Date(m.created_at)))}
            </span>
            <span style={{ flex: 1 }}>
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
            </span>
            <span className={m.direction === 'in' ? 'kh-ok kh-num' : 'kh-stop kh-num'}>
              {m.direction === 'in' ? '+' : '−'}
              {fmt(m.qty)}
            </span>
          </div>
        ))
      )}
    </HopThoai>
  )
}

/** Nút ⓘ cạnh mã ở dòng phiếu — tự giữ trạng thái mở, màn cha không phải biết. */
export function NutTraNhanh({
  vt,
}: {
  vt: { id: string; code: string; name: string; unit: string; qty_ok?: number | null }
}) {
  const [mo, setMo] = useState(false)
  return (
    <>
      <button
        type="button"
        className="mo"
        style={{ width: 'auto', marginLeft: 6 }}
        onClick={() => setMo(true)}
        aria-label={`Tra nhanh ${vt.code}`}
        title="Tra nhanh: tồn theo kệ, biến động gần nhất"
      >
        ⓘ
      </button>
      {mo && (
        <TraNhanh
          vt={{ ...vt, qty_ok: vt.qty_ok ?? null }}
          onClose={() => setMo(false)}
        />
      )}
    </>
  )
}
