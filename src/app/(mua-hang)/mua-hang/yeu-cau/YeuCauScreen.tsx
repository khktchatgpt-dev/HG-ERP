'use client'

import './yeu-cau.css'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'
import { MEETING_LEVEL, MEETING_LEVELS } from '@/lib/supply-meeting'
import type { SupplyScope } from '@/lib/supply-scope'
import { LuoiLenh } from './luoi-lenh'
import { useYeuCau } from './useYeuCau'
import type { YcTab, YeuCauRow } from './yeu-cau.shared'

/**
 * LỆNH SẢN XUẤT CỦA CUNG ỨNG (/mua-hang/yeu-cau) — khuôn C · Danh sách, lối ERP
 * KHÔNG kit (docs/erp-khong-kit.md). Dựng lại 03/12/2026 theo bản vẽ đã duyệt:
 * https://claude.ai/artifact/V3TnMB1etmsKTkA4g1Nn36 (tầng 1).
 *
 * Câu màn trả lời: "Lệnh nào còn thiếu đồ, cần đặt gì?" — nên trục chính là MỨC
 * RỦI RO (đúng hàm của bảng họp), không phải danh sách lệnh xếp theo mã. Mỗi lệnh
 * một hàng; bấm ▸ mở các đơn mua của lệnh ngay dưới dòng, không phải vào từng đơn.
 *
 * Khung sáu tầng, chép từ NPL theo lệnh (`../npl`) — KHÔNG import chéo CSS.
 */
export function YeuCauScreen({
  rows,
  today,
  canEdit,
  meId,
  defaultScope,
  urlScope,
  initialMuc,
  capNhat,
}: {
  rows: YeuCauRow[]
  today: string
  canEdit: boolean
  meId: string
  defaultScope: SupplyScope
  urlScope: SupplyScope | null
  /** `?muc=` — mức rủi ro hoặc 'cung-ung' (từ ô số của Bàn làm việc). */
  initialMuc: string | null
  capNhat: string
}) {
  const d = useYeuCau(rows, meId, defaultScope, urlScope, initialMuc)

  /* CHỐT CHIỀU CAO = 100dvh − đỉnh màn: chỉ lưới cuộn, đầu cột + chân tổng dính. */
  const goc = useRef<HTMLDivElement>(null)
  const [cao, setCao] = useState('calc(100dvh - 60px)')
  useLayoutEffect(() => {
    const el = goc.current
    if (!el) return
    const doi = () =>
      setCao(`calc(100dvh - ${Math.round(el.getBoundingClientRect().top)}px)`)
    doi()
    window.addEventListener('resize', doi)
    return () => window.removeEventListener('resize', doi)
  }, [])

  const tabs: { key: YcTab; label: string }[] = [
    { key: 'all', label: 'Tất cả' },
    { key: 'toi', label: 'Cung ứng đang giữ' },
    ...MEETING_LEVELS.map((k) => ({ key: k as YcTab, label: MEETING_LEVEL[k].label })),
  ]
  const dung = d.dem.stop ?? 0

  return (
    <div className="yc yc" ref={goc} style={{ height: cao }}>
      <div className="yc-ph">
        <span className="crumb">Mua hàng ›</span>
        <h1>Lệnh sản xuất</h1>
        <span className="ctx">
          <b>{d.rows.length}</b> {d.scope === 'toi' ? 'lệnh của tôi' : 'lệnh đang chạy'}
          {dung > 0 && (
            <>
              {' · '}
              <b className="stop">{dung}</b> nguy cơ dừng SX
            </>
          )}
        </span>
        <span className="act">
          {/* Sổ lệnh: xuất ĐÚNG các lệnh đang hiện (phạm vi + tab + ô tìm). */}
          <a
            className="nut"
            aria-disabled={d.kept.length === 0}
            title="Mỗi lệnh một dòng, kèm đơn mua và sản phẩm + thông số của các lệnh đang hiện"
            href={
              d.kept.length === 0
                ? undefined
                : `/api/dept/supply/so-lenh?ids=${d.kept.map((r) => r.id).join(',')}&loc=${encodeURIComponent(
                    `${d.scope === 'toi' ? 'Của tôi' : 'Cả phòng'} · ${d.nhanTab}${d.q.trim() ? ` · tìm “${d.q.trim()}”` : ''}`,
                  )}`
            }
          >
            Xuất Sổ lệnh ({d.kept.length})
          </a>
          <a className="nut" href="/api/dept/supply/hop-report">
            Excel họp
          </a>
          {canEdit && (
            <Link className="nut pri" href="/mua-hang/don/moi">
              + Soạn đơn mua
            </Link>
          )}
        </span>
      </div>

      <div className="yc-tabs" role="tablist" aria-label="Mức rủi ro của lệnh">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            className="yc-tab"
            aria-selected={d.tab === t.key}
            onClick={() => d.setTab(d.tab === t.key ? 'all' : t.key)}
          >
            {t.label}
            <span className="c">{d.dem[t.key] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="yc-fb">
        <span className="seg" role="group" aria-label="Phạm vi">
          <button
            type="button"
            aria-pressed={d.scope === 'toi'}
            onClick={() => d.setScope('toi')}
            title="Lệnh có đơn tôi phụ trách"
          >
            Của tôi <span className="mono">{d.mineCount}</span>
          </button>
          <button
            type="button"
            aria-pressed={d.scope === 'phong'}
            onClick={() => d.setScope('phong')}
            title="Mọi lệnh đang chạy"
          >
            Cả phòng <span className="mono">{d.allRows.length}</span>
          </button>
        </span>
        <input
          type="search"
          aria-label="Tìm lệnh"
          placeholder="Tìm mã lệnh, khách hoặc mã đơn hàng…"
          value={d.q}
          onChange={(e) => d.setQ(e.target.value)}
        />
        {d.coLoc && (
          <button type="button" className="lnk" onClick={d.boLoc}>
            Bỏ lọc
          </button>
        )}
        {d.kept.length > 0 && (
          <span className="sp">
            <button type="button" className="lnk" onClick={d.moHet}>
              {d.tatCaMo ? 'Gập tất cả' : 'Mở tất cả đơn'}
            </button>
          </span>
        )}
      </div>

      <LuoiLenh d={d} today={today} canEdit={canEdit} />

      <div className="yc-sb">
        <span>
          Đang xem <b>{d.kept.length}</b> / {d.rows.length} lệnh · khung nhìn: {d.nhanTab}
        </span>
        <span>Khẩn xếp trước, cùng mức thì mốc gần trước</span>
        <span>“Sẽ trễ” = đơn đã chốt, hẹn về sau mốc vật tư của lệnh</span>
        <span>Cập nhật {capNhat}</span>
      </div>
    </div>
  )
}
