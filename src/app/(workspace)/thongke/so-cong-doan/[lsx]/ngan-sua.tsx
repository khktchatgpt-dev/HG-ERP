'use client'

import { Fragment, useState } from 'react'
import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { api, apiErrorText } from '@/lib/api'
import { parseSo } from '@/lib/so-da-ghi'
import { khoaO } from '@/lib/so-lenh-ngay'
import type {
  SclDong,
  SoCongDoanLenhPayload,
} from '@/modules/dept/production/so-cong-doan-lenh.service'
import { fmt } from '../../da-ghi/so-da-ghi.shared'
import type { OChon } from './luoi-lenh'

/**
 * NGĂN SỬA NHANH (bản vẽ 01/12/2026 GDwpPjrf…, artboard C): bấm ô ngày → các dòng
 * sổ của ô đó, sửa Đạt / Lỗi tại chỗ. KHÔNG có đường ghi mới — gọi đúng API "Lưu
 * thay đổi" của Sổ theo ngày (cùng quyền, cùng chốt sổ, cùng gác biên bản lỗi).
 * Bị chặn thì nói vì sao + cách gỡ ngay trong ngăn, nút Lưu nền xám.
 * Sửa số BẮT lý do (≥ 5 ký tự) — ghi vào nhật ký sửa sổ (0308) cùng số trước →
 * sau; dòng đã từng sửa bày lần sửa gần nhất ngay dưới dòng.
 */
const LY_DO_MIN = 5
export function NganSua({
  p,
  o,
  nhan,
  dong,
}: {
  p: SoCongDoanLenhPayload
  o: OChon
  nhan: (c: string) => string
  dong: () => void
}) {
  const router = useRouterBao()
  const ds = p.dong[`${khoaO(o.row_id, o.stage)}|${o.ngay}`] ?? []
  const [nhap, setNhap] = useState<Record<string, { qty: string; defect: string }>>(() =>
    Object.fromEntries(
      ds.map((x) => [x.id, { qty: String(x.qty), defect: String(x.defect) }]),
    ),
  )
  const [lyDo, setLyDo] = useState('')
  const [busy, setBusy] = useState(false)
  const [loi, setLoi] = useState<string | null>(null)
  const [xong, setXong] = useState<string | null>(null)
  const dmy = `${o.ngay.slice(8)}/${o.ngay.slice(5, 7)}/${o.ngay.slice(0, 4)}`

  const doi = ds
    .map((x) => {
      const n = nhap[x.id]
      const qty = parseSo(n?.qty ?? '')
      const defect = parseSo(n?.defect ?? '')
      return { x, qty, defect }
    })
    .filter(({ x, qty, defect }) => qty !== x.qty || defect !== x.defect)
  const sai = doi.find(
    ({ qty, defect }) => qty == null || defect == null || qty < 0 || defect < 0,
  )
  const khoa = ds.find((x) => doi.some((d) => d.x.id === x.id) && x.khoa)
  const khongQuyen = ds.find((x) => doi.some((d) => d.x.id === x.id) && !x.sua)
  const why = p.closed
    ? 'Lệnh đã kết thúc — sổ khoá'
    : doi.length === 0
      ? 'Chưa đổi số nào'
      : sai
        ? 'Có ô không phải số — gõ lại (số lẻ dùng dấu phẩy)'
        : khoa
          ? 'Sổ ngày của tổ đã chốt'
          : khongQuyen
            ? 'Chỉ người ghi dòng hoặc quản đốc sửa được'
            : lyDo.trim().length < LY_DO_MIN
              ? `Ghi lý do sửa (ít nhất ${LY_DO_MIN} ký tự) — ví dụ "gõ nhầm 15 thành 51"`
              : null

  const luu = async () => {
    if (why || busy) return
    setBusy(true)
    setLoi(null)
    try {
      await api('/api/dept/production/so-da-ghi', {
        method: 'POST',
        body: {
          edits: doi.map(({ x, qty, defect }) => ({
            id: x.id,
            ...(qty !== x.qty ? { qty } : {}),
            ...(defect !== x.defect ? { defect_qty: defect } : {}),
          })),
          deletes: [],
          reason: lyDo.trim(),
        },
      })
      setXong(`Đã lưu ${doi.length} dòng lúc ${new Date().toLocaleTimeString('vi-VN')}`)
      setLyDo('')
      router.refresh()
    } catch (e) {
      setLoi(apiErrorText(e))
    } finally {
      setBusy(false)
    }
  }

  const tong = ds.reduce((a, x) => a + (parseSo(nhap[x.id]?.qty ?? '') ?? 0), 0)
  return (
    <aside className="sx-ngan" aria-label={`Dòng sổ ${o.ten} ngày ${dmy}`}>
      <div className="h">
        <span>
          <b>{o.ten}</b> · {nhan(o.stage)} · <span className="num">{dmy}</span>
        </span>
        <button type="button" className="sx-xo" onClick={dong} aria-label="Đóng ngăn">
          ✕
        </button>
      </div>
      <div className="b">
        {ds.length === 0 ? (
          <>
            <p className="mut">Chưa có dòng sổ chính thức nào cho ô này.</p>
            {!p.closed && (
              <Link
                className="sx-btn p"
                href={`/thongke/ghi?lsx=${p.lsx.id}&stage=${o.stage}`}
              >
                Ghi {nhan(o.stage)}
              </Link>
            )}
          </>
        ) : (
          <>
            <table className="sx-tb">
              <thead>
                <tr>
                  <th>Phiếu</th>
                  <th>Tổ · người</th>
                  <th className="r">Đạt</th>
                  <th className="r">Lỗi</th>
                </tr>
              </thead>
              <tbody>
                {ds.map((x) => {
                  const sua = x.sua && !x.khoa && !p.closed
                  const sc = x.sua_cuoi
                  return (
                    <Fragment key={x.id}>
                      <tr className="d">
                        <td>
                          {x.doc_no ? (
                            <Link
                              className="lnk num"
                              href={`/thongke/da-ghi?phieu=${encodeURIComponent(x.doc_no)}`}
                            >
                              {x.doc_no}
                            </Link>
                          ) : (
                            <span className="mut">lẻ</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'normal' }}>
                          {x.team ?? '—'}
                          {x.nguoi && <span className="mut"> · {x.nguoi}</span>}
                        </td>
                        {(['qty', 'defect'] as const).map((k) => (
                          <td key={k} className="r">
                            <input
                              className="sx-in num"
                              style={{ width: 64, textAlign: 'right' }}
                              value={nhap[x.id]?.[k] ?? ''}
                              disabled={!sua}
                              inputMode="decimal"
                              aria-label={`${k === 'qty' ? 'Đạt' : 'Lỗi'} phiếu ${x.doc_no ?? ''}`}
                              onChange={(e) => {
                                setXong(null)
                                setNhap((s) => ({
                                  ...s,
                                  [x.id]: { ...s[x.id], [k]: e.target.value },
                                }))
                              }}
                            />
                          </td>
                        ))}
                      </tr>
                      {sc && (
                        <tr className="sc">
                          <td colSpan={4}>
                            Đã sửa {suaTxt(sc)} · {sc.ai ?? '—'} ·{' '}
                            <span className="num">{lucTxt(sc.luc)}</span>
                            {sc.reason ? (
                              <> — {sc.reason}</>
                            ) : (
                              <span className="mut"> — không ghi lý do</span>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>Σ ô</td>
                  <td className="r num">{fmt(tong)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>

            {ds.some((x) => x.khoa) && (
              <div className="sx-note stop">
                <span>
                  Sổ ngày {dmy} đã chốt — ô chỉ xem.{' '}
                  <Link className="lnk" href={`/thongke/ngay?date=${o.ngay}`}>
                    Mở chốt ở Sổ ngày ›
                  </Link>
                </span>
              </div>
            )}

            {!p.closed && ds.some((x) => x.sua && !x.khoa) && (
              <label className="ly">
                <span>
                  Lý do sửa <span className="mut">(bắt buộc khi đổi số)</span>
                </span>
                <textarea
                  className="sx-in"
                  rows={2}
                  maxLength={300}
                  value={lyDo}
                  placeholder="Ví dụ: tổ báo lại, gõ nhầm 15 thành 51"
                  onChange={(e) => {
                    setXong(null)
                    setLyDo(e.target.value)
                  }}
                />
              </label>
            )}

            <div className="act">
              <button
                type="button"
                className={why ? 'sx-btn k' : 'sx-btn p'}
                aria-disabled={!!why || busy}
                onClick={luu}
              >
                {busy ? 'Đang lưu…' : 'Lưu sửa'}
              </button>
              <Link className="lnk" href={`/thongke/da-ghi?date=${o.ngay}&cd=${o.stage}`}>
                Mở ở Sổ theo ngày ›
              </Link>
            </div>
            {why && doi.length > 0 && <p className="sx-why">{why}</p>}
            {loi && <p className="sx-why stop">{loi}</p>}
            {xong && <p className="ok">{xong}</p>}
            <p className="mut" style={{ fontSize: 11 }}>
              Sửa đi qua đúng “Lưu thay đổi” của Sổ theo ngày: cùng quyền, cùng chốt sổ;
              số cũ + lý do vào nhật ký sửa sổ; phiếu đã có biên bản lỗi thì biên bản báo
              “sổ đã đổi”.
            </p>
          </>
        )}
      </div>
    </aside>
  )
}

function suaTxt(sc: NonNullable<SclDong['sua_cuoi']>): string {
  const p: string[] = []
  if (sc.qty_before !== sc.qty_after)
    p.push(`đạt ${fmt(sc.qty_before)} → ${fmt(sc.qty_after)}`)
  if (sc.defect_before !== sc.defect_after)
    p.push(`lỗi ${fmt(sc.defect_before)} → ${fmt(sc.defect_after)}`)
  return p.join(', ') || 'số'
}

/** dd/mm hh:mm theo giờ VN. */
function lucTxt(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
