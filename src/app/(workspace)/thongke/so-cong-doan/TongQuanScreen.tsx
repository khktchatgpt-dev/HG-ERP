'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ApNhom,
  ApNut,
  DauTrang,
  Rong,
  SxKhung,
  ThanhTT,
} from '@/app/(workspace)/production/_erp/khung'
import {
  cotCongDoan,
  demChip,
  locChip,
  phanTram,
  timKhop,
  vuongOf,
  type TqChip,
  type TqLenh,
  type TqO,
} from '@/lib/so-cong-doan-tong'
import type { SoCongDoanTongPayload } from '@/modules/dept/production/so-cong-doan-tong.service'
import { cx, fmt } from '../da-ghi/so-da-ghi.shared'
import { CachXem } from './cach-xem'

/**
 * SỔ CÔNG ĐOẠN · TỔNG QUAN — khuôn C, KHÔNG kit (bản vẽ 01/12/2026
 * https://claude.ai/artifact/GDwpPjrfSVPL8xo8UUo93t artboard A, duyệt Q1–Q7).
 *
 * Trả lời: "mỗi lệnh đã làm tới đâu ở từng công đoạn, lệnh nào cần nhìn?" — mỗi
 * lệnh một dòng, mỗi công đoạn một cột: đã làm LŨY KẾ / cần đúng đơn vị + thanh %.
 * Không cộng dọc (chi tiết, cụm, bộ là ba đơn vị; mỗi lệnh một kết cấu). Bấm ô →
 * tầng theo ngày lọc sẵn lệnh + công đoạn (B2 sẽ thay bằng trang riêng của lệnh).
 */
const CHIPS: { key: TqChip; label: string }[] = [
  { key: 'co-so', label: 'Đang có sổ' },
  { key: 'chua', label: 'Chưa bắt đầu' },
  { key: 'vuot', label: 'Vượt cần' },
  { key: 'tat-ca', label: 'Tất cả' },
]

const W = { lenh: 170, ma: 40, cd: 165 }

export function TongQuanScreen({ p }: { p: SoCongDoanTongPayload }) {
  const [chip, setChip] = useState<TqChip>('co-so')
  const [tim, setTim] = useState('')
  const [caCot, setCaCot] = useState(false)
  const nhan = (c: string) => p.nhan[c] ?? c

  const dem = useMemo(() => demChip(p.lenh), [p.lenh])
  const ds = useMemo(
    () => p.lenh.filter((l) => locChip(l, chip) && timKhop(l, tim)),
    [p.lenh, chip, tim],
  )
  // Cột mặc định: công đoạn có SỐ ở ít nhất một lệnh đang bày — 11 công đoạn
  // không vừa 1280; phần còn lại bật bằng nút (chỉ toàn số 0).
  const tatCaCot = cotCongDoan(ds, p.thu_tu)
  const coSoCot = tatCaCot.filter((c) => ds.some((l) => l.o[c]?.some((u) => u.done > 0)))
  const cot = caCot || coSoCot.length === 0 ? tatCaCot : coSoCot
  const anCot = tatCaCot.length - coSoCot.length
  const rong = W.lenh + W.ma + cot.length * W.cd + 190

  const thangHref = (l: TqLenh, cd: string) =>
    `/thongke/so-cong-doan/thang?${new URLSearchParams({
      ...(l.ghi_cuoi ? { thang: l.ghi_cuoi.slice(0, 7) } : {}),
      cd,
      ca: '1',
      tim: l.code,
    }).toString()}`

  return (
    <SxKhung label="Sổ công đoạn">
      <div className="sx-body">
        <DauTrang
          crumb="Thống kê sản xuất › Theo dõi"
          title="Sổ công đoạn"
          ctx={
            <>
              <b>{dem['co-so']}</b> lệnh có sổ · {dem['tat-ca']} lệnh đang chạy / đã duyệt
              {p.ghi_gan_nhat && (
                <>
                  {' '}
                  · ghi gần nhất <span className="num">{dmy(p.ghi_gan_nhat)}</span>
                </>
              )}
            </>
          }
          actions={
            <>
              <ApNhom>
                <ApNut href="/thongke/da-ghi">Sổ theo ngày</ApNut>
              </ApNhom>
              <ApNhom>
                <ApNut primary href="/thongke/ghi">
                  Ghi sản lượng
                </ApNut>
              </ApNhom>
            </>
          }
        />

        <CachXem on="tong" />

        <div className="sx-hc">
          <span role="group" aria-label="Lọc lệnh" style={{ display: 'contents' }}>
            {CHIPS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={cx('c', chip === c.key && 'on')}
                aria-pressed={chip === c.key}
                onClick={() => setChip(c.key)}
              >
                {c.label} <b className="num">{dem[c.key]}</b>
              </button>
            ))}
          </span>
          {anCot > 0 && (
            <>
              <span className="sep" />
              <button
                type="button"
                className={cx('c', caCot && 'on')}
                aria-pressed={caCot}
                onClick={() => setCaCot((x) => !x)}
              >
                {caCot ? 'Chỉ công đoạn có số' : `+ ${anCot} công đoạn chưa có số`}
              </button>
            </>
          )}
          <input
            className="sx-in"
            value={tim}
            onChange={(e) => setTim(e.target.value)}
            placeholder="Tìm lệnh, khách"
            aria-label="Tìm lệnh, khách"
            style={{ width: 200, marginLeft: 'auto' }}
          />
        </div>

        {p.lenh.length === 0 ? (
          <Rong
            tieuDe="Chưa có lệnh nào đang chạy"
            lyDo="Sổ công đoạn bày lệnh đã duyệt / đang sản xuất — chưa có lệnh nào như vậy."
            tiep={
              <Link href="/thongke/lenh" className="sx-btn">
                Lệnh sản xuất
              </Link>
            }
          />
        ) : ds.length === 0 ? (
          <Rong
            tieuDe="Không lệnh nào khớp"
            lyDo={
              tim.trim()
                ? `Không lệnh hay khách nào có “${tim.trim()}” trong nhóm đang chọn.`
                : 'Nhóm đang chọn không có lệnh nào.'
            }
            tiep={
              <button
                type="button"
                className="sx-btn"
                onClick={() => {
                  setTim('')
                  setChip('tat-ca')
                }}
              >
                Xem tất cả {dem['tat-ca']} lệnh
              </button>
            }
          />
        ) : (
          <div className="sx-grid">
            <table className="sx-tb sx-tq" style={{ width: rong }}>
              <colgroup>
                <col style={{ width: W.lenh }} />
                <col style={{ width: W.ma }} />
                {cot.map((c) => (
                  <col key={c} style={{ width: W.cd }} />
                ))}
                <col />
              </colgroup>
              <thead>
                <tr>
                  <th>Lệnh</th>
                  <th className="r">Mã</th>
                  {cot.map((c) => (
                    <th key={c}>{nhan(c)}</th>
                  ))}
                  <th>Vướng</th>
                </tr>
              </thead>
              <tbody>
                {ds.map((l) => {
                  const vg = vuongOf(l, p.thu_tu, nhan)
                  return (
                    <tr key={l.id} className="d">
                      <td title={l.customer ?? undefined}>
                        <Link className="lnk" href={`/thongke/lsx/${l.id}`}>
                          {l.code}
                        </Link>
                        {l.status === 'approved' && (
                          <span className="mut"> · đã duyệt</span>
                        )}
                      </td>
                      <td className="r num">{l.n_ma}</td>
                      {cot.map((c) =>
                        l.o[c] ? (
                          <td key={c} className="o">
                            <Link
                              href={thangHref(l, c)}
                              className="sx-tq-o"
                              title={`${l.code} · ${nhan(c)} — mở theo ngày`}
                            >
                              {l.o[c].map((u) => (
                                <O key={`${u.level}|${u.unit}`} u={u} />
                              ))}
                            </Link>
                          </td>
                        ) : (
                          <td
                            key={c}
                            className="c mut"
                            title="Lệnh không đi qua công đoạn này"
                          >
                            ·
                          </td>
                        ),
                      )}
                      <td style={{ whiteSpace: 'normal' }}>
                        {vg.length === 0 ? (
                          <span className="mut">—</span>
                        ) : (
                          vg.map((v, i) => (
                            <div
                              key={i}
                              className={cx(
                                v.tone === 'stop' && 'sx-tq-stop',
                                v.tone === 'warn' && 'sx-tq-warn',
                                v.tone === 'mut' && 'mut',
                              )}
                            >
                              {v.text}
                            </div>
                          ))
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={cot.length + 3} style={{ whiteSpace: 'normal' }}>
                    {ds.length} lệnh · không cộng dọc: chi tiết, cụm, bộ là ba đơn vị và
                    mỗi lệnh một kết cấu
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}

        <ThanhTT
          left="Ô = đã làm lũy kế / cần · bấm ô mở theo ngày đúng lệnh + công đoạn"
          right="Cần · đã làm cùng hàm Hồ sơ lệnh (Khối lượng theo công đoạn)"
        />
      </div>
    </SxKhung>
  )
}

/** Đơn vị viết tắt trong ô (đầy đủ ở tooltip). */
const tat = (unit: string) => (unit === 'chi tiết' ? 'ct' : unit)

function O({ u }: { u: TqO }) {
  const pt = phanTram(u)
  const vuot = u.needed > 0 && u.done > u.needed
  return (
    <span
      className="sx-tq-u"
      title={`${fmt(u.done)} / ${fmt(u.needed)} ${u.unit}${vuot ? ` · vượt ${fmt(u.done - u.needed)}` : pt != null ? ` · ${pt}%` : ''}`}
    >
      <span className={cx('v', vuot && 'sx-tq-stop', u.done === 0 && 'mut')}>
        <b className="num">{fmt(u.done)}</b>
        <span className="num"> / {fmt(u.needed)}</span> {tat(u.unit)}
      </span>
      <span className={cx('bar', vuot && 'vuot', pt != null && pt >= 100 && !vuot && 'du')}>
        <i style={{ width: `${Math.min(100, pt ?? 0)}%` }} />
      </span>
    </span>
  )
}

const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
