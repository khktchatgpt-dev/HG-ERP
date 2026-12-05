'use client'

import { useRef, type KeyboardEvent } from 'react'
import {
  giaDong,
  lechGia,
  type DongNhanNgoai,
  type TinhTrangNhan,
} from '@/lib/kho-nhap-ngoai-don'
import { CHO_GHI_HANG_KHOA } from '@/lib/kho-phieu-nhap'
import { useBeRong } from '@/lib/use-be-rong'
import { GoiY, OChu, OSo, docSoVn } from '../../_erp/o-nhap'
import { NutMa, type MaDangChon } from '../../_erp/ngan-ma'

const fmt = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 })
/** Ô giá / tiền bỏ trống là CHƯA CÓ GIÁ, không phải 0. */
const docGia = (v: string): number | null => (v.trim() === '' ? null : docSoVn(v))

const TINH_TRANG: { value: TinhTrangNhan; label: string }[] = [
  { value: 'ok', label: 'Đạt' },
  { value: 'blocked', label: 'Sai quy cách' },
]

function OTinhTrang({
  r,
  patch,
  disabled,
}: {
  r: DongNhanNgoai
  patch: (p: Partial<DongNhanNgoai>) => void
  disabled: boolean
}) {
  return (
    <select
      className="kh-o"
      value={r.tinh_trang}
      onChange={(e) => patch({ tinh_trang: e.target.value as TinhTrangNhan })}
      aria-label={`Tình trạng ${r.code}`}
      disabled={disabled}
      style={r.tinh_trang === 'blocked' ? { color: 'var(--kh-warn)', fontWeight: 600 } : undefined} // prettier-ignore
    >
      {TINH_TRANG.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  )
}

/**
 * Một dòng nhắc dưới ô đơn giá — chỉ MỘT câu, và chỉ khi có điều đáng nói
 * (bản vẽ 30/11: "nhắc ngắn hơn"). Lệch xa giá lần trước đứng trước mọi câu khác.
 */
function nhacGia(
  r: DongNhanNgoai,
  batGia: boolean,
): { tone: 'mut' | 'warn' | 'stop'; text: string } | null {
  const g = giaDong(r)
  const k = lechGia(g.don_gia, r.gia_truoc)
  if (k != null && r.gia_truoc != null)
    return {
      tone: 'warn',
      text:
        k >= 1
          ? `gấp ${fmt(Math.round(k))} lần (trước ${fmt(r.gia_truoc)})`
          : `chỉ 1/${fmt(Math.round(1 / k))} (trước ${fmt(r.gia_truoc)})`,
    }
  if (g.tu_chia && g.don_gia != null)
    return { tone: 'mut', text: 'tự chia từ thành tiền' }
  if (r.gia_truoc == null)
    return g.don_gia == null && batGia
      ? { tone: 'stop', text: 'chưa có giá — gõ vào' }
      : null
  if (g.don_gia === r.gia_truoc) return { tone: 'mut', text: 'giá lần trước' }
  return { tone: 'mut', text: `lần trước ${fmt(r.gia_truoc)}` }
}

/**
 * ENTER XUỐNG DÒNG như Excel (bản vẽ 30/11): ô số / giá / tiền của dòng i nhảy
 * sang cùng cột dòng i+1. Ô tự chốt số lúc Enter (OSo) rồi mới chuyển — hoãn
 * một nhịp để lượt chốt chạy trước.
 */
function enterXuong(e: KeyboardEvent<HTMLDivElement>) {
  if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.shiftKey) return
  const m = /^nhan-(qty|gia|tien)-(\d+)$/.exec((e.target as HTMLElement).id)
  if (!m) return
  const next = document.getElementById(`nhan-${m[1]}-${Number(m[2]) + 1}`)
  if (!(next instanceof HTMLInputElement)) return
  e.preventDefault()
  setTimeout(() => {
    next.focus()
    next.select()
  }, 0)
}

/**
 * LƯỚI NHẬP NGOÀI ĐƠN — Kho lối ERP · B6, không kit. Không có cột Đặt / Đã về
 * (không có đơn để so); Tồn nay chỉ để đối chiếu bằng mắt — nhập không có trần.
 * 30/11/2026: thêm Đơn giá (chưa VAT) + Thành tiền — gõ ô nào cũng được, ô kia tự
 * tính (nền xám). Khung < 600px (điện thoại): mỗi dòng một khối, ô số to.
 */
export function LuoiNgoai({
  rows,
  patch,
  xoa,
  tong,
  busy,
  batGia,
  thieuGia,
  chon,
  selId,
  moiTao,
}: {
  rows: DongNhanNgoai[]
  patch: (i: number, p: Partial<DongNhanNgoai>) => void
  xoa: (i: number) => void
  tong: {
    tong: number
    so_dong: number
    dung_duoc: number
    vao_khoa: number
    tien: number
    co_gia: number
  }
  busy: boolean
  /** Lý do đang chọn có bắt đơn giá không (mua lẻ, khác). */
  batGia: boolean
  /** Dòng i đang thiếu giá mà người dùng đã bấm Ghi sổ — tô đỏ ô. */
  thieuGia: (i: number) => boolean
  /** Đứng ở dòng nào thì ngăn phải bày mã đó. */
  chon: (vt: MaDangChon, mở?: boolean) => void
  selId: string | null
  /** Mã vừa tạo nhanh trong phiếu này — gắn nhãn "mới tạo" (chưa đủ hồ sơ). */
  moiTao?: ReadonlySet<string>
}) {
  const khung = useRef<HTMLDivElement>(null)
  const rong = useBeRong(khung)
  /* "Sai quy cách" tạm ẩn (`CHO_GHI_HANG_KHOA`, 26/10/2026): mua ngoài đơn mà hàng
     sai thì không nhập phần sai — lô khoá chưa có lối ra. */
  const coTinhTrang = CHO_GHI_HANG_KHOA || rows.some((r) => r.tinh_trang === 'blocked')
  const ghiChuCho = (r: DongNhanNgoai) =>
    r.tinh_trang === 'blocked' ? 'bắt buộc: vì sao sai quy cách' : 'ghi chú'

  /** Hai ô giá của một dòng — dùng chung cho lưới và khổ điện thoại. */
  const oGia = (r: DongNhanNgoai, i: number) => {
    const g = giaDong(r)
    const thieu = thieuGia(i)
    const nhac = nhacGia(r, batGia)
    return {
      gia: (
        <>
          <OSo
            id={`nhan-gia-${i}`}
            value={g.don_gia == null ? '' : String(g.don_gia)}
            onCommit={(v) => patch(i, { don_gia: docGia(v), tien_go: null })}
            placeholder={batGia ? 'đơn giá' : 'để trống = bình quân'}
            label={`Đơn giá ${r.code}`}
            tone={thieu ? 'need' : g.tu_chia ? 'tu' : undefined}
            disabled={busy}
          />
          {nhac && <GoiY tone={nhac.tone}>{nhac.text}</GoiY>}
        </>
      ),
      tien: (
        <OSo
          id={`nhan-tien-${i}`}
          value={g.thanh_tien == null ? '' : String(g.thanh_tien)}
          onCommit={(v) => {
            const n = docGia(v)
            patch(i, n == null ? { tien_go: null } : { tien_go: n })
          }}
          placeholder={batGia ? 'hoặc thành tiền' : ''}
          label={`Thành tiền ${r.code}`}
          tone={thieu ? 'need' : !g.tu_chia && g.thanh_tien != null ? 'tu' : undefined}
          disabled={busy}
        />
      ),
    }
  }

  if (rong > 0 && rong < 600)
    return (
      <div
        ref={khung}
        className="kh-pl"
        aria-label="Dòng hàng nhận"
        onKeyDown={enterXuong}
      >
        {rows.length === 0 && (
          <div className="kh-pl-dong kh-mut">
            <span className="full">
              Chưa có dòng nào — gõ mã hoặc tên vật tư ở ô “Thêm dòng”.
            </span>
          </div>
        )}
        {rows.map((r, i) => {
          const o = oGia(r, i)
          return (
            <div key={r.id} className="kh-pl-dong">
              <span style={{ minWidth: 0 }}>
                <span className="kh-ma">{r.code}</span>
                {moiTao?.has(r.id) && <span className="kh-tag warn">mới tạo</span>}
                <NutMa vt={{ ...r, qty_ok: r.ton }} chon={chon} />
                <span style={{ display: 'block', fontWeight: 600 }}>{r.name}</span>
                <span
                  className="kh-mut kh-num"
                  style={{ display: 'block', fontSize: 12 }}
                >
                  tồn nay {r.ton == null ? '?' : fmt(r.ton)} {r.unit}
                </span>
              </span>
              <span>
                <OSo
                  id={`nhan-qty-${i}`}
                  value={String(r.qty)}
                  onCommit={(v) => patch(i, { qty: docSoVn(v) })}
                  label={`Nhận ${r.code}`}
                  disabled={busy}
                />
              </span>
              <span className="full" style={{ display: 'flex', gap: 8 }}>
                <span style={{ flex: 1 }}>{o.gia}</span>
                <span style={{ flex: 1 }}>{o.tien}</span>
              </span>
              <span className="full" style={{ display: 'flex', gap: 8 }}>
                {coTinhTrang && (
                  <OTinhTrang r={r} patch={(p) => patch(i, p)} disabled={busy} />
                )}
                <span style={{ flex: 1 }}>
                  <OChu
                    id={`nhan-note-${i}`}
                    value={r.note}
                    onCommit={(v) => patch(i, { note: v })}
                    placeholder={ghiChuCho(r)}
                    label={`Ghi chú ${r.code}`}
                    disabled={busy}
                  />
                </span>
                <button
                  type="button"
                  className="kh-btn"
                  onClick={() => xoa(i)}
                  aria-label={`Bỏ dòng ${r.code}`}
                  disabled={busy}
                >
                  Bỏ
                </button>
              </span>
            </div>
          )
        })}
      </div>
    )

  const hep = rong > 0 && rong < 1000
  return (
    <div ref={khung} className="kh-grid" onKeyDown={enterXuong}>
      <table className="kh-tb" aria-label="Dòng hàng nhận">
        <colgroup>
          <col style={{ width: 34 }} />
          <col style={{ width: 104 }} />
          <col />
          <col style={{ width: 56 }} />
          <col style={{ width: 90 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 132 }} />
          {coTinhTrang && <col style={{ width: 132 }} />}
          <col style={{ width: hep ? 150 : 220 }} />
          <col style={{ width: 52 }} />
        </colgroup>
        <thead>
          <tr>
            <th>#</th>
            <th>Mã</th>
            <th>Tên vật tư</th>
            <th>ĐVT</th>
            <th className="r" title="Chỉ để đối chiếu bằng mắt — nhập không có trần">
              Tồn nay
            </th>
            <th className="r">Nhận</th>
            <th
              className="r"
              title="Đơn giá chưa VAT — mua lẻ không hoá đơn thì giá thực trả"
            >
              Đơn giá chưa VAT
            </th>
            <th className="r" title="Gõ thành tiền thì đơn giá tự chia theo số Nhận">
              Thành tiền
            </th>
            {coTinhTrang && <th>Tình trạng</th>}
            <th>Ghi chú</th>
            <th aria-label="Bỏ dòng" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const o = oGia(r, i)
            const k = lechGia(giaDong(r).don_gia, r.gia_truoc)
            return (
              <tr
                key={r.id}
                className={[
                  'd f',
                  r.id === selId && 'chon',
                  thieuGia(i) ? 'thieu-gia' : k != null && 'lech-gia',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => chon({ ...r, qty_ok: r.ton })}
                onFocus={() => chon({ ...r, qty_ok: r.ton })}
              >
                <td className="kh-num kh-mut">{i + 1}</td>
                <td className="kh-ma">
                  {r.code}
                  <NutMa vt={{ ...r, qty_ok: r.ton }} chon={chon} />
                </td>
                <td title={r.name}>
                  {r.name}
                  {moiTao?.has(r.id) && <span className="kh-tag warn">mới tạo</span>}
                </td>
                <td className="kh-mut">{r.unit}</td>
                <td className="r kh-num kh-mut">
                  {r.ton == null ? <span className="kh-empty">?</span> : fmt(r.ton)}
                </td>
                <td className="r go">
                  <OSo
                    id={`nhan-qty-${i}`}
                    value={String(r.qty)}
                    onCommit={(v) => patch(i, { qty: docSoVn(v) })}
                    label={`Nhận ${r.code}`}
                    disabled={busy}
                  />
                  {r.tinh_trang === 'blocked' && r.qty > 0 && (
                    <GoiY tone="warn">
                      {fmt(r.qty)} {r.unit} vào KHOÁ
                    </GoiY>
                  )}
                </td>
                <td className="r go">{o.gia}</td>
                <td className="r go">{o.tien}</td>
                {coTinhTrang && (
                  <td className="go">
                    <OTinhTrang r={r} patch={(p) => patch(i, p)} disabled={busy} />
                  </td>
                )}
                <td className="go">
                  <OChu
                    id={`nhan-note-${i}`}
                    value={r.note}
                    onCommit={(v) => patch(i, { note: v })}
                    placeholder={ghiChuCho(r)}
                    label={`Ghi chú ${r.code}`}
                    disabled={busy}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="mo"
                    style={{ width: 'auto', color: 'var(--kh-stop)' }}
                    onClick={() => xoa(i)}
                    aria-label={`Bỏ dòng ${r.code}`}
                    disabled={busy}
                  >
                    Bỏ
                  </button>
                </td>
              </tr>
            )
          })}
          {rows.length === 0 && (
            <tr>
              <td
                colSpan={coTinhTrang ? 11 : 10}
                className="kh-mut"
                style={{ textAlign: 'center', padding: 20 }}
              >
                Chưa có dòng nào — gõ mã hoặc tên vật tư ở ô “Thêm dòng” phía trên, hoặc
                bấm “Dán từ Excel”. Mã chưa có trong danh mục thì gõ tên ở ô “Thêm dòng”
                rồi chọn “＋ Tạo nhanh vật tư” — không phải rời phiếu.
              </td>
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={5}>Tổng · {rows.length} dòng</td>
            <td className="r kh-num">{fmt(tong.tong)}</td>
            <td className="r" style={{ fontWeight: 400, fontSize: 12 }}>
              {tong.co_gia}/{tong.so_dong} dòng có giá
            </td>
            <td className="r kh-num">{fmt(tong.tien)}</td>
            <td colSpan={coTinhTrang ? 3 : 2} style={{ fontWeight: 400 }}>
              chưa VAT · cột Nhận nhiều ĐVT, chỉ để đếm
              {coTinhTrang &&
                ` · ${fmt(tong.dung_duoc)} dùng được · ${fmt(tong.vao_khoa)} vào khoá`}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
