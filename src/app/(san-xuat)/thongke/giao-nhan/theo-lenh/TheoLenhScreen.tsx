'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  DauTrang,
  Rong,
  SxKhung,
  TabNgang,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import { useRouterBao } from '@/lib/tai-trang'
import type { TheoLenhPayload } from '@/modules/dept/production/transfer-docs.service'
import { bacCot, ChuGiaiDt, ODuThieu } from '../o-du-thieu'
import { dmy } from '../giao-nhan.shared'

type Tab = 'cho_giao' | 'tat_ca' | 'chua_bang'
type Lenh = TheoLenhPayload['lsx'][number]

const TAB_NHAN: Record<Tab, string> = {
  cho_giao: 'Có hàng chờ giao',
  tat_ca: 'Tất cả',
  chua_bang: 'Chưa có bảng chi tiết',
}
const trongTab = (l: Lenh, t: Tab) =>
  t === 'tat_ca' ? true : t === 'cho_giao' ? l.cho_giao : !l.co_bang

/**
 * THEO LỆNH — "lệnh nào giao chưa đủ, thiếu bao nhiêu?" (B1, bản vẽ CDbbzH7k…
 * khung 3). Khuôn C, không kit. Mỗi lệnh một hàng, mỗi cột một công đoạn đếm
 * theo bậc của nó — không cộng dọc. Tab "Có hàng chờ giao" = CHÍNH tập lệnh của
 * tab Chờ giao (cùng `tinhBulk`). Bấm hàng mở trang lệnh, tab Đủ / thiếu.
 */
export function TheoLenhScreen({ p, tabDau }: { p: TheoLenhPayload; tabDau: Tab }) {
  const router = useRouterBao()
  const [tab, setTabS] = useState<Tab>(tabDau)
  const [tim, setTim] = useState('')
  const setTab = (t: Tab) => {
    setTabS(t)
    const u = new URL(window.location.href)
    if (t === 'cho_giao') u.searchParams.delete('tab')
    else u.searchParams.set('tab', t)
    window.history.replaceState(null, '', u)
  }

  const khop = useMemo(() => {
    const q = tim.trim().toLowerCase()
    return q
      ? p.lsx.filter((l) => `${l.code} ${l.customer_name}`.toLowerCase().includes(q))
      : p.lsx
  }, [p.lsx, tim])
  const rows = khop.filter((l) => trongTab(l, tab))
  /** Chỉ cột công đoạn có lệnh nào đó đi qua. */
  const cot = p.stages.filter((s) => p.lsx.some((l) => l.cells[s.code]))
  const moLenh = (id: string) => router.push(`/thongke/giao-nhan/lenh/${id}`)

  return (
    <SxKhung bare label="Theo lệnh — giao đủ chưa">
      <div className="sx-body">
        <DauTrang
          crumb="3 · Theo dõi BTP"
          title="Theo lệnh — giao đủ chưa"
          ctx={<>lệnh đang chạy · hôm nay {dmy(p.today)}</>}
        />
        <div style={{ display: 'flex', alignItems: 'stretch' }}>
          <div style={{ flex: 1 }}>
            <TabNgang
              label="Lọc lệnh"
              tabs={(['cho_giao', 'tat_ca', 'chua_bang'] as Tab[]).map((t) => ({
                key: t,
                label: TAB_NHAN[t],
                on: tab === t,
                n: khop.filter((l) => trongTab(l, t)).length,
                onClick: () => setTab(t),
              }))}
            />
          </div>
          <div className="sx-hc" style={{ borderBottom: '1px solid var(--sx-line)' }}>
            <label className="c">
              <input
                value={tim}
                onChange={(e) => setTim(e.target.value)}
                placeholder="Tìm lệnh, khách…"
                aria-label="Tìm lệnh, khách"
                style={{ width: 200 }}
              />
            </label>
          </div>
        </div>
        {tab !== 'chua_bang' && <ChuGiaiDt />}

        <div className="sx-grid">
          {rows.length === 0 ? (
            <Rong
              tieuDe={
                tab === 'cho_giao'
                  ? 'Không lệnh nào còn hàng xong chưa giao'
                  : tab === 'chua_bang'
                    ? 'Mọi lệnh đang chạy đã có bảng chi tiết'
                    : 'Không có lệnh nào khớp'
              }
              lyDo={
                tim
                  ? `Không lệnh nào khớp "${tim}".`
                  : tab === 'cho_giao'
                    ? 'Mọi hàng đã làm xong đều đã có phiếu giao sang công đoạn sau.'
                    : 'Không còn gì phải nạp.'
              }
              tiep={
                tab !== 'tat_ca' ? (
                  <button type="button" className="lnk" onClick={() => setTab('tat_ca')}>
                    Xem tất cả lệnh ›
                  </button>
                ) : undefined
              }
            />
          ) : tab === 'chua_bang' ? (
            <table className="sx-tb sx-ds">
              <colgroup>
                <col style={{ width: 200 }} />
                <col />
                <col style={{ width: 80 }} />
                <col style={{ width: 220 }} />
              </colgroup>
              <thead>
                <tr>
                  <th>Lệnh</th>
                  <th>Khách</th>
                  <th className="r">Mã</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td className="ma">{l.code}</td>
                    <td>{l.customer_name}</td>
                    <td className="r num">{l.n_ma}</td>
                    <td>
                      <Link className="lnk" href={`/thiet-lap/lo-trinh?lsx=${l.id}`}>
                        Mở Lộ trình công đoạn ›
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table
              className="sx-tb sx-dt"
              style={{ minWidth: 200 + 48 + cot.length * 92 }}
            >
              <colgroup>
                <col style={{ width: 200 }} />
                <col style={{ width: 48 }} />
                {cot.map((s) => (
                  <col key={s.code} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th>Lệnh</th>
                  <th className="r">Mã</th>
                  {cot.map((s) => (
                    <th key={s.code} className="r" title={s.label}>
                      {s.label}
                      <small>{bacCot(p.lsx.map((l) => l.cells[s.code]))}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr
                    key={l.id}
                    className="d"
                    tabIndex={0}
                    onClick={() => moLenh(l.id)}
                    onKeyDown={(e) => e.key === 'Enter' && moLenh(l.id)}
                  >
                    <td className="ma" title={l.customer_name}>
                      {l.code}
                    </td>
                    <td className="r num">{l.n_ma}</td>
                    {cot.map((s) =>
                      l.co_bang ? (
                        <ODuThieu key={s.code} so={l.cells[s.code]} />
                      ) : (
                        <td key={s.code} className="na">
                          —
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <ThanhTT
          left={`${rows.length} / ${p.lsx.length} lệnh · bấm lệnh mở trang lệnh, tab Đủ / thiếu`}
          right="Không cộng dọc: mỗi cột một đơn vị · cần theo tổng đơn, không chia đợt"
        />
      </div>
    </SxKhung>
  )
}
