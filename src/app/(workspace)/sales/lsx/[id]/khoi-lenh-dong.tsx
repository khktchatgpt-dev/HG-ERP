'use client'

import Link from 'next/link'
import { Fragment } from 'react'
import { Panel, TH, TD, NUM, Nhan } from '../../_erp/ui'
import { gomTheoSp, tenNgan } from '@/lib/lsx-gom-sp'
import { fmtN, type DongView } from './lenh.shared'
import type { LenhCtx } from './useLenh'

/**
 * LƯỚI DÒNG LỆNH theo NHÓM (PO / bộ sưu tập — cấu trúc in, D1): STT · Mã SP ·
 * Mã khách · Tên · ĐVT · SL · CBM · Đợt xuất (theo lô) · Quy cách · Bản — 10
 * cột. Dòng đổi ở bản phát lại hiện nhãn "bản N". Chân: Cộng n dòng + Σ SL.
 *
 * GOM THEO SP GỐC (15/12/2026, bản vẽ UCvXuLuGfnmEVKXQRvLrUP): trong mỗi nhóm, SP có
 * ≥ 2 dòng (chi tiết hàng bù, hoặc một SP tách theo đợt) đứng dưới MỘT hàng SP — ảnh,
 * mã HG, mã khách gốc, tên hồ sơ, SL chỉ cộng khi cùng ĐVT. Gập / mở từng khối.
 */
export function KhoiLenhDong({ d }: { d: LenhCtx }) {
  const l = d.lsx
  const spKeys = d.groups.flatMap((g) =>
    gomTheoSp(g.lines).flatMap((b) => (b.sp ? [`${g.id}|${b.sp.code}`] : [])),
  )
  const allGap = spKeys.length > 0 && spKeys.every((k) => d.gap.has(k))
  return (
    <Panel
      title="Dòng lệnh"
      count={`${d.tong.lines} dòng · ${d.groups.length} nhóm`}
      label="Dòng lệnh"
      note={
        d.tong.bomMissing > 0 ? (
          <span className="text-[var(--warn)]">
            {d.tong.bomMissing} dòng có SP chưa chốt BOM
          </span>
        ) : undefined
      }
      actions={
        <span className="flex items-center gap-3">
          {spKeys.length > 0 && (
            <button
              type="button"
              onClick={() => d.setGap(new Set(allGap ? [] : spKeys))}
              className="text-xs text-[var(--primary)] hover:underline"
            >
              {allGap ? 'Mở hết SP' : 'Gập hết SP'}
            </button>
          )}
          {d.can.lines && (
            <Link
              href={`/sales/lsx/${l.id}/dong`}
              className="text-xs text-[var(--primary)] hover:underline"
            >
              Soạn dòng lệnh
            </Link>
          )}
        </span>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1100px] border-collapse">
          <thead>
            <tr>
              <th className={`${TH} w-10 text-right`}>#</th>
              <th className={`${TH} w-[150px]`}>Mã SP</th>
              <th className={`${TH} w-[150px]`}>Mã khách</th>
              <th className={TH}>Tên</th>
              <th className={`${TH} w-14`}>ĐVT</th>
              <th className={`${TH} w-20 text-right`}>SL</th>
              <th className={`${TH} w-20 text-right`}>CBM</th>
              <th className={`${TH} w-[220px]`}>Đợt xuất</th>
              <th className={`${TH} w-[200px]`}>Quy cách</th>
              <th className={`${TH} w-16`}>Bản</th>
            </tr>
          </thead>
          <tbody>
            {d.groups.map((g) => {
              let n = 0
              return (
                <Fragment key={g.id}>
                  <tr className="bg-muted/50">
                    <td className={`${TD} h-8 text-[13px] font-semibold`} colSpan={10}>
                      {g.title || g.po_no || '(nhóm không tên)'}
                      {g.po_no && g.title && (
                        <span className="text-muted-foreground ml-2 font-mono text-xs">
                          PO {g.po_no}
                        </span>
                      )}
                      {g.buyer_name && (
                        <span className="text-muted-foreground ml-2 text-xs">
                          · {g.buyer_name}
                        </span>
                      )}
                      {g.sales_order_code && (
                        <span className="text-muted-foreground ml-2 font-mono text-xs">
                          · đơn {g.sales_order_code}
                        </span>
                      )}
                      <span className="text-muted-foreground ml-2 text-xs font-normal">
                        {g.lines.length} dòng ·{' '}
                        {fmtN(g.lines.reduce((s, x) => s + x.qty, 0))} SP
                      </span>
                    </td>
                  </tr>
                  {gomTheoSp(g.lines).map((b) => {
                    if (!b.sp) {
                      n += 1
                      return <DongRow key={b.lines[0].id} d={d} x={b.lines[0]} stt={n} />
                    }
                    const sp = b.sp
                    const k = `${g.id}|${sp.code}`
                    const gap = d.gap.has(k)
                    const info = d.sps[sp.code]
                    const hangBu = b.lines.every((x) => !x.product_id)
                    const first = n
                    n += b.lines.length
                    return (
                      <Fragment key={k}>
                        <tr className="bg-muted/25">
                          <td className={TD}>
                            <button
                              type="button"
                              onClick={() => d.toggleGap(k)}
                              aria-expanded={!gap}
                              aria-label={`${gap ? 'Mở' : 'Gập'} ${sp.count} dòng của ${sp.code}`}
                              className="text-muted-foreground hover:text-foreground w-full text-left"
                            >
                              {gap ? '▸' : '▾'}
                            </button>
                          </td>
                          <td className={`${TD} font-mono text-xs whitespace-nowrap`}>
                            {sp.code}
                          </td>
                          <td className={`${TD} font-mono text-xs font-semibold`}>
                            {sp.root ?? '—'}
                          </td>
                          <td className={TD}>
                            <div className="flex min-w-0 items-center gap-2">
                              {info?.image_src ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={info.image_src}
                                  alt=""
                                  className="h-7 w-7 shrink-0 object-contain"
                                />
                              ) : (
                                <span className="text-muted-foreground border-border flex h-7 w-7 shrink-0 items-center justify-center border border-dashed text-[9px] leading-none">
                                  chưa ảnh
                                </span>
                              )}
                              <span
                                className="truncate font-semibold"
                                title={info?.name ?? ''}
                              >
                                {info?.name ?? sp.code}
                              </span>
                            </div>
                          </td>
                          <td className={`${TD} text-muted-foreground`}>
                            {sp.unit ?? ''}
                          </td>
                          <td
                            className={`${TD} ${NUM} ${sp.qty === null ? 'text-muted-foreground' : 'font-semibold'}`}
                          >
                            {sp.qty === null ? `${sp.count} dòng` : fmtN(sp.qty)}
                          </td>
                          <td className={TD} />
                          <td className={`${TD} truncate text-xs`}>
                            {hangBu ? (
                              <span className="text-[var(--warn)]">
                                hàng bù · không tính định mức
                              </span>
                            ) : (
                              <span className="text-muted-foreground">
                                {sp.count} dòng{gap ? ' · đã gập' : ''}
                              </span>
                            )}
                          </td>
                          <td className={`${TD} text-muted-foreground text-xs`}>
                            {gap && hangBu ? 'đã gập' : ''}
                          </td>
                          <td className={TD} />
                        </tr>
                        {!gap &&
                          b.lines.map((x, i) => (
                            <DongRow key={x.id} d={d} x={x} stt={first + i + 1} inSp />
                          ))}
                      </Fragment>
                    )
                  })}
                </Fragment>
              )
            })}
            {d.tong.lines === 0 && (
              <tr>
                <td
                  colSpan={10}
                  className={`${TD} text-muted-foreground py-6 text-center`}
                >
                  Lệnh chưa có dòng — bấm “Soạn dòng lệnh” để nạp từ đơn và soạn quy cách.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-muted/60 font-medium">
              <td className={`${TD} border-b-0`} colSpan={5}>
                Cộng {fmtN(d.tong.lines)} dòng
              </td>
              <td className={`${TD} ${NUM} border-b-0`}>{fmtN(d.tong.qty)}</td>
              <td className={`${TD} ${NUM} text-muted-foreground border-b-0`}>
                {fmtN(
                  Math.round(
                    d.groups
                      .flatMap((g) => g.lines)
                      .reduce((s, x) => s + (x.cbm ?? 0), 0) * 100,
                  ) / 100,
                )}
              </td>
              <td className={`${TD} border-b-0`} colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
    </Panel>
  )
}

/** Một dòng lệnh. Trong khối SP (`inSp`) mã SP đã ở hàng đầu, tên rút gọn (Q2). */
function DongRow({
  d,
  x,
  stt,
  inSp = false,
}: {
  d: LenhCtx
  x: DongView
  stt: number
  inSp?: boolean
}) {
  const l = d.lsx
  return (
    <tr className="hover:bg-muted/40">
      <td className={`${TD} ${NUM} text-muted-foreground`}>{stt}</td>
      <td className={`${TD} font-mono text-xs whitespace-nowrap`}>
        {inSp ? null : x.product_id ? (
          <Link
            href={`/thu-vien/${x.product_id}`}
            className="text-[var(--primary)] hover:underline"
          >
            {x.product_code}
          </Link>
        ) : (
          <span className="text-[var(--warn)]">{x.product_code || 'chưa có mã'}</span>
        )}
      </td>
      <td className={`${TD} font-mono text-xs`}>
        {inSp && <span className="text-muted-foreground mr-1">└</span>}
        {x.customer_item_code ?? '—'}
      </td>
      <td className={`${TD} truncate`} title={x.name_vi ?? ''}>
        {(inSp ? tenNgan(x.name_vi) : x.name_vi) || '—'}
      </td>
      <td className={`${TD} text-muted-foreground`}>{x.unit}</td>
      <td className={`${TD} ${NUM}`}>{fmtN(x.qty)}</td>
      <td className={`${TD} ${NUM} text-muted-foreground`}>
        {x.cbm ? x.cbm.toLocaleString('vi-VN') : '—'}
      </td>
      <td className={`${TD} truncate font-mono text-xs`} title={x.ship_text}>
        {x.ship_text || <span className="text-[var(--warn)]">chưa có đợt</span>}
      </td>
      <td className={`${TD} truncate text-xs`} title={x.spec_summary}>
        {x.spec_summary || '—'}
      </td>
      <td className={TD}>
        {x.changed_in_rev && x.changed_in_rev === l.revision && l.revision > 1 ? (
          <Nhan tone="warn">bản {x.changed_in_rev}</Nhan>
        ) : null}
      </td>
    </tr>
  )
}
