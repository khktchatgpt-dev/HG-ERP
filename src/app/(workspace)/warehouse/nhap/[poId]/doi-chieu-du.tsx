'use client'

import { useState } from 'react'
import type { DongNhan } from '@/lib/kho-phieu-nhap'
import {
  CHON_DU_TRONG,
  kiemChonDu,
  LY_DO_DU,
  type ChonDu,
  type LyDoDuKey,
} from '@/lib/kho-doi-chieu'
import { HopThoai } from '../../_erp/o-nhap'

const fmt = (n: number) => n.toLocaleString('vi-VN')
const tien = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`

export type DongDu = { r: DongNhan; du: number }

/**
 * HỘP "ĐỐI CHIẾU VỚI ĐƠN" lúc bấm Ghi sổ (11/12/2026, bản vẽ khung ②
 * https://claude.ai/artifact/Vooh3uMGPUkzUAfX7mGJTV, duyệt Q1–Q6). Chỉ mở khi có
 * dòng DƯ ngoài dung sai. Mỗi dòng dư chọn tính tiền / không và lý do — không
 * điền sẵn (Q2, Q3). Dòng thiếu chỉ bày để biết: đơn tiếp tục chờ NCC, Cung ứng
 * quyết giao bù hay chốt thiếu (Q6). Luật + câu chặn ở `lib/kho-doi-chieu`.
 */
export function HopDoiChieu({
  poCode,
  du,
  thieu,
  chon,
  setChon,
  gia,
  lanNay,
  busy,
  onGhiSo,
  onClose,
}: {
  poCode: string
  du: DongDu[]
  /** Dòng nhận ít hơn phần còn chờ (đã gõ số > 0). */
  thieu: DongNhan[]
  chon: Record<string, ChonDu>
  setChon: (poLineId: string, p: Partial<ChonDu>) => void
  /** Đơn giá vốn theo ĐVT đặt của dòng đơn (cùng `poLineUnitCosts` máy chủ dùng). */
  gia: Record<string, number>
  lanNay: number
  busy: boolean
  onGhiSo: () => void
  onClose: () => void
}) {
  const [bam, setBam] = useState(false)
  const chan = kiemChonDu(
    du.map((d) => ({ po_line_id: d.r.po_line_id, code: d.r.code, name: d.r.name })),
    chon,
  )
  const nhayToi = () => {
    if (!chan) return
    const c = chon[chan.po_line_id] ?? CHON_DU_TRONG
    const o = c.free == null ? 'du-tien' : c.ly_do === '' ? 'du-ly' : 'du-khac'
    document.getElementById(`${o}-${chan.po_line_id}`)?.focus()
  }
  const tienDu = (d: DongDu): number | null => {
    const c = chon[d.r.po_line_id]
    if (c?.free == null) return null // chưa chọn: chưa vào tổng
    if (c.free) return 0
    const g = gia[d.r.po_line_id]
    return g == null ? null : d.du * g
  }
  const tongTien = du.reduce((a, d) => a + (tienDu(d) ?? 0), 0)
  const chuaGia = du.some((d) => chon[d.r.po_line_id]?.free === false && gia[d.r.po_line_id] == null) // prettier-ignore

  const tieuDe = [
    `${du.length} dòng dư`,
    thieu.length ? `${thieu.length} dòng thiếu` : null,
    `lần này ${fmt(lanNay)}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <HopThoai
      title={`Ghi sổ phiếu nhập — đối chiếu với đơn ${poCode}`}
      subtitle={tieuDe}
      onClose={onClose}
      width={1060}
      footer={
        <>
          {chan && (
            <button
              type="button"
              className={bam ? 'chua kh-stop kh-lnk' : 'chua kh-mut kh-lnk'}
              style={{ fontFamily: 'inherit', border: 0, background: 'none' }}
              role={bam ? 'alert' : undefined}
              onClick={nhayToi}
            >
              Chưa ghi sổ được: {chan.message}
            </button>
          )}
          <button type="button" className="kh-btn" onClick={onClose}>
            Quay lại sửa số
          </button>
          <button
            type="button"
            className="kh-btn p"
            aria-disabled={chan || busy ? true : undefined}
            title={chan?.message}
            onClick={() => {
              if (busy) return
              if (chan) {
                setBam(true)
                return nhayToi()
              }
              onGhiSo()
            }}
          >
            {busy ? 'Đang ghi sổ…' : 'Ghi sổ'}
          </button>
        </>
      }
    >
      <table className="kh-tb" style={{ minWidth: 980 }}>
        <colgroup>
          <col style={{ width: 92 }} />
          <col />
          <col style={{ width: 52 }} />
          <col style={{ width: 82 }} />
          <col style={{ width: 82 }} />
          <col style={{ width: 92 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 104 }} />
          <col style={{ width: 210 }} />
        </colgroup>
        <thead>
          <tr>
            <th>Mã</th>
            <th>Tên</th>
            <th>ĐVT</th>
            <th className="r">Còn chờ</th>
            <th className="r">Lần này</th>
            <th className="r">Dư / thiếu</th>
            <th>Phần dư</th>
            <th className="r">Tiền phần dư</th>
            <th>Lý do</th>
          </tr>
        </thead>
        <tbody>
          <tr className="grp c-warn">
            <td colSpan={9}>
              <span className="ten">Nhận dư — cần xác nhận ({du.length})</span>
            </td>
          </tr>
          {du.map((d) => {
            const id = d.r.po_line_id
            const c = chon[id] ?? CHON_DU_TRONG
            const t = tienDu(d)
            const thieuO = bam && chan?.po_line_id === id
            return (
              <tr key={id} className="d">
                <td className="kh-ma">{d.r.code}</td>
                <td
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                  title={d.r.name}
                >
                  {d.r.name}
                </td>
                <td>{d.r.unit}</td>
                <td className="r kh-num">{fmt(d.r.qty_open)}</td>
                <td className="r kh-num">{fmt(d.r.qty)}</td>
                <td className="r kh-num kh-warn">
                  <b>+{fmt(d.du)}</b>
                </td>
                <td>
                  <select
                    id={`du-tien-${id}`}
                    style={{ display: 'block' }}
                    className="kh-o"
                    aria-label={`Phần dư ${d.r.code} có tính tiền không`}
                    aria-invalid={thieuO && c.free == null ? true : undefined}
                    value={c.free == null ? '' : c.free ? 'khong' : 'tinh'}
                    disabled={busy}
                    onChange={
                      (e) =>
                      setChon(id, { free: e.target.value === '' ? null : e.target.value === 'khong' }) // prettier-ignore
                    }
                  >
                    <option value="">— chọn —</option>
                    <option value="tinh">Tính tiền</option>
                    <option value="khong">Không tính tiền</option>
                  </select>
                </td>
                <td className="r kh-num">
                  {c.free == null ? (
                    <span className="kh-mut">—</span>
                  ) : t == null ? (
                    <span className="kh-mut" title="Dòng đơn chưa có giá">
                      chưa có giá
                    </span>
                  ) : (
                    tien(t)
                  )}
                </td>
                <td>
                  <select
                    id={`du-ly-${id}`}
                    style={{ display: 'block' }}
                    className="kh-o"
                    aria-label={`Lý do nhận dư ${d.r.code}`}
                    aria-invalid={thieuO && c.ly_do === '' ? true : undefined}
                    value={c.ly_do}
                    disabled={busy}
                    onChange={(e) =>
                      setChon(id, { ly_do: e.target.value as LyDoDuKey | '' })
                    }
                  >
                    <option value="">— chọn lý do —</option>
                    {LY_DO_DU.map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.key === 'dat_sai_so'
                          ? 'Đơn đặt sai số — báo Cung ứng'
                          : x.label}
                      </option>
                    ))}
                  </select>
                  {c.ly_do === 'khac' && (
                    <input
                      id={`du-khac-${id}`}
                      className="kh-o"
                      style={{ display: 'block', marginTop: 4 }}
                      value={c.khac}
                      maxLength={300}
                      disabled={busy}
                      placeholder="ghi lý do"
                      aria-label={`Lý do khác ${d.r.code}`}
                      onChange={(e) => setChon(id, { khac: e.target.value })}
                    />
                  )}
                </td>
              </tr>
            )
          })}
          {thieu.length > 0 && (
            <tr className="grp">
              <td colSpan={9}>
                <span className="ten">
                  Còn thiếu — đơn tiếp tục chờ NCC giao ({thieu.length})
                </span>
              </td>
            </tr>
          )}
          {thieu.map((r) => (
            <tr key={r.po_line_id} className="d">
              <td className="kh-ma">{r.code}</td>
              <td
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={r.name}
              >
                {r.name}
              </td>
              <td>{r.unit}</td>
              <td className="r kh-num">{fmt(r.qty_open)}</td>
              <td className="r kh-num">{fmt(r.qty)}</td>
              <td className="r kh-num kh-mut">−{fmt(r.qty_open - r.qty)}</td>
              <td colSpan={3} className="kh-mut">
                còn chờ {fmt(r.qty_open - r.qty)} · Cung ứng quyết giao bù / chốt thiếu
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={7}>
              Tiền phần dư vào phiếu
              {chuaGia ? (
                <span className="kh-mut"> · có dòng đơn chưa có giá, chưa cộng</span>
              ) : null}
            </td>
            <td className="r kh-num">
              <b>{tien(tongTien)}</b>
            </td>
            <td />
          </tr>
        </tfoot>
      </table>
    </HopThoai>
  )
}
