'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { api, apiErrorText } from '@/lib/api'
import { isoToVn, todayVn } from '@/lib/date-vn'
import type { BienDongGanDay, StockByBin } from '@/modules/dept/warehouse/stock.repo'
import { gopPhieu } from '../ton/khung-ma'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })
const TT: Record<string, string> = { qc: 'chờ kiểm', blocked: 'khoá' }

/** Mã đang đứng ở dòng phiếu — chỉ cần chừng này để ngăn phải tự tra phần còn lại. */
export type MaDangChon = {
  id: string
  code: string
  name: string
  unit: string
  /** Tồn dùng được màn đã có sẵn; null/bỏ trống = tính từ tồn theo kệ vừa tải. */
  qty_ok?: number | null
}

type ChiTiet = { ke: StockByBin[]; bienDong: BienDongGanDay[] }

/**
 * STATE của ngăn Mã đang chọn — mỗi màn lập phiếu giữ một cái. `chon(vt)` khi bấm /
 * Tab vào một dòng; `chon(vt, true)` khi bấm ⓘ (khung hẹp: mở ngăn đè lên lưới).
 */
export function useNganMa() {
  const [sel, setSel] = useState<MaDangChon | null>(null)
  const [mo, setMo] = useState(false)
  // Người dùng đã bấm ✕: ngăn không tự bật lại khi đứng vào dòng khác; bấm ⓘ mới mở lại.
  const [an, setAn] = useState(false)
  return {
    sel,
    mo,
    chon: (vt: MaDangChon, mở = false) => {
      if (!mở && an) return
      if (mở) setAn(false)
      setSel((cu) => (cu?.id === vt.id ? cu : vt))
      if (mở) setMo(true)
    },
    dong: () => {
      setMo(false)
      setSel(null)
      setAn(true)
    },
  }
}

/** Lưới + ngăn phải cạnh nhau, cùng chiều cao (Dynamics FactBox — docs/erp-khong-kit.md §2). */
export function ThanCoNgan({ children, ngan }: { children: ReactNode; ngan: ReactNode }) {
  return (
    <div className="kh-than">
      <div className="kh-than-chinh">{children}</div>
      {ngan}
    </div>
  )
}

/** Nút ⓘ cạnh mã: chọn dòng và (khung hẹp) mở ngăn. */
export function NutMa({
  vt,
  chon,
}: {
  vt: MaDangChon
  chon: (vt: MaDangChon, mở?: boolean) => void
}) {
  return (
    <button
      type="button"
      className="mo kh-ngan-nut"
      onClick={(e) => {
        e.stopPropagation()
        chon(vt, true)
      }}
      aria-label={`Xem tồn và biến động ${vt.code}`}
      title="Tồn theo kệ, biến động gần nhất"
    >
      ⓘ
    </button>
  )
}

/**
 * NGĂN PHẢI "MÃ ĐANG CHỌN" (05/12/2026, chủ dự án duyệt bản vẽ): lập phiếu mà muốn
 * kiểm tra tồn / lịch sử của mã không phải rời phiếu. Chỉ ĐỌC — nguồn
 * `stock/[materialId]` (cùng khung mã của Tồn kho). Sửa tồn / giá / thông tin vật
 * tư đi các màn có quyền và vòng duyệt của chúng; ngăn chỉ chỉ đường tới đúng mã.
 *
 * ≥ 1100px: cột cố định bên phải lưới. Hẹp hơn: ẩn; bấm ⓘ ở dòng mở đè lên lưới.
 */
export function NganMa({
  vt,
  delta,
  mo,
  onDong,
}: {
  vt: MaDangChon | null
  /** Phiếu này sẽ CỘNG (+) hoặc TRỪ (−) bao nhiêu vào tồn dùng được; 0/bỏ trống = không bày "Sau phiếu này". */
  delta?: number | null
  mo: boolean
  onDong: () => void
}) {
  const id = vt?.id ?? null
  const [d, setD] = useState<{ id: string; v: ChiTiet } | null>(null)
  const [loi, setLoi] = useState<{ id: string; text: string } | null>(null)
  useEffect(() => {
    if (!id) return
    let huy = false
    Promise.resolve(api<ChiTiet>(`/api/dept/warehouse/stock/${id}`))
      .then(
        (x) => !huy && setD({ id, v: { ke: x?.ke ?? [], bienDong: x?.bienDong ?? [] } }),
      )
      .catch(
        (e) =>
          !huy && setLoi({ id, text: apiErrorText(e, 'Không tải được chi tiết mã') }),
      )
    return () => {
      huy = true
    }
  }, [id])

  const cls = mo ? 'kh-ngan mo' : 'kh-ngan'
  // Chưa chọn dòng nào thì KHÔNG chiếm chỗ — ngăn chỉ hiện khi có mã để bày (05/12/2026).
  if (!vt && !mo) return null
  if (!vt)
    return (
      <aside className={`${cls} rong`} aria-label="Mã đang chọn">
        <b>Chọn một dòng</b>
        <span>Ngăn này bày tồn theo kệ và biến động gần nhất của mã đang đứng.</span>
        {mo && (
          <button type="button" className="kh-btn" onClick={onDong}>
            Đóng
          </button>
        )}
      </aside>
    )

  const ct = d?.id === id ? d.v : null
  const loiMa = loi?.id === id ? loi.text : null
  const ton =
    vt.qty_ok ??
    (ct
      ? ct.ke.filter((k) => k.stock_status === 'ok').reduce((a, k) => a + k.qty, 0)
      : null)
  const sau = delta && ton != null ? ton + delta : null
  const bd = ct ? gopPhieu(ct.bienDong) : []
  const ma = encodeURIComponent(vt.code)
  return (
    <aside className={cls} aria-label={`Mã đang chọn ${vt.code}`}>
      <div className="dau">
        <span className="kh-ma">{vt.code}</span>
        <b>{vt.name}</b>
        <button
          type="button"
          className="dong"
          onClick={onDong}
          aria-label="Đóng ngăn"
          title="Đóng ngăn — bấm ⓘ cạnh mã để mở lại"
        >
          ✕
        </button>
      </div>
      <dl className="kv">
        <dt>Dùng được</dt>
        <dd className="kh-num kh-b">
          {ton == null ? '?' : fmt(ton)} {vt.unit}
        </dd>
        {sau != null && (
          <>
            <dt>Sau phiếu này</dt>
            <dd className={`kh-num kh-b ${sau < 0 ? 'kh-stop' : ''}`}>
              {fmt(sau)} {vt.unit}
            </dd>
          </>
        )}
      </dl>
      <h4>Tồn theo kệ</h4>
      {loiMa ? (
        <span className="kh-stop">{loiMa}</span>
      ) : !ct ? (
        <span className="kh-mut">Đang tải…</span>
      ) : ct.ke.length === 0 ? (
        <span className="kh-mut">Không còn hàng ở kệ nào.</span>
      ) : (
        ct.ke.map((k, i) => (
          <div key={i} className="ln">
            <span className={k.bin_code ? undefined : 'kh-mut'}>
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
      <h4>Gần nhất</h4>
      {loiMa ? null : !ct ? (
        <span className="kh-mut">Đang tải…</span>
      ) : bd.length === 0 ? (
        <span className="kh-mut">Chưa có phiếu nào ghi mã này.</span>
      ) : (
        bd.map((m) => (
          <div key={m.id} className="ln">
            <span className="kh-num kh-mut">
              {isoToVn(todayVn(new Date(m.created_at))).slice(0, 5)}
            </span>
            <span>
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
            <span className={`kh-num ${m.direction === 'in' ? 'kh-ok' : 'kh-stop'}`}>
              {m.direction === 'in' ? '+' : '−'}
              {fmt(m.qty)}
            </span>
          </div>
        ))
      )}
      <div className="chan">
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
    </aside>
  )
}
