'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ngayVtl,
  soVtl,
  VTL_LOC,
  VTL_LOC_LABEL,
  VTL_TT_LABEL,
  type VtlLoc,
  type VtlTT,
  type VtlVatTu,
} from '@/lib/vat-tu-theo-lenh'
import { lop, type Xem } from './vtl.shared'

/** VẬT TƯ THEO LỆNH — ô lưới và hook nhỏ dùng chung các tờ. CSS ở `vtl.css`. */

/** Chốt chiều cao màn = 100dvh − đỉnh: chỉ lưới cuộn, đầu và chân lưới dính. */
export function useCao() {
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
  return { goc, cao }
}

/**
 * Cuộn dòng đang chọn vào khung lưới. Hai lúc cần: ngăn chi tiết mở ra làm lưới thấp đi
 * (dòng vừa bấm ở nửa dưới bị che), và lối nhảy chọn một dòng ở xa (danh sách Cần hỏi
 * của trang Bảng kê mua, liên kết "Sửa ở Bảng kê mua" của trang Theo dõi).
 * `scroll-margin` của `tr.dc` (vtl.css) chừa chỗ cho đầu và chân lưới dính.
 */
export function useCuonToiDongChon(khoa: string | null) {
  useEffect(() => {
    if (!khoa) return
    const id = requestAnimationFrame(() =>
      document.querySelector('.vtl .v-luoi tr.dc')?.scrollIntoView({ block: 'nearest' }),
    )
    return () => cancelAnimationFrame(id)
  }, [khoa])
}

const CHAM: Record<VtlTT, string> = {
  chua_don: 'stop',
  chua_don_co_ton: 'wait',
  don_nhap: 'wait',
  dat_thieu: 'stop',
  cho_ve: 'run',
  du: 'done',
  khong_so: '',
}

export function TrangThai({ tt }: { tt: VtlTT }) {
  return (
    <>
      <span className={lop('cham', CHAM[tt])} />
      {VTL_TT_LABEL[tt]}
    </>
  )
}

const ngayDu = (iso: string) =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`

/** Ô "Đã đặt" / "Đã về": số 0 là gạch mờ, không phải số 0 in đậm. */
function ODat({ x, title }: { x: number; title?: string }) {
  return x > 0 ? (
    <td className="n m" title={title}>
      {soVtl(x)}
    </td>
  ) : (
    <td className="n m z" title={title}>
      —
    </td>
  )
}

/** Ô "Còn thiếu" / "Còn phải đặt": bằng 0 hoặc không so thì để TRỐNG. */
function OCon({ x, doDam }: { x: number | null; doDam?: boolean }) {
  return <td className={lop('n', 'm', doDam ? 'pd' : 'k')}>{x ? soVtl(x) : ''}</td>
}

/**
 * Mười ô bên phải của một vật tư — đặt hàng (số · lần · ngày) · nhập kho (số · lần
 * · ngày) · còn thiếu · còn phải đặt · tồn kho · tình trạng. Dùng chung cho tờ sản
 * phẩm và tờ Cả lệnh nên hai tờ không thể bày khác nhau.
 */
export function OPhai({ v }: { v: VtlVatTu }) {
  // Đỏ chỉ khi người mua phải lên đơn ngay; kho có tồn / đơn nháp thì đậm thường.
  const doDam = v.tt === 'chua_don' || v.tt === 'dat_thieu'
  return (
    <>
      <ODat
        x={v.dat}
        title={v.nhap > 0 ? `Đơn còn nháp ${soVtl(v.nhap)}, chưa tính` : undefined}
      />
      <td className="ln m">{v.lanDat || ''}</td>
      <td className="dn m" title={v.ngayDat ? ngayDu(v.ngayDat) : undefined}>
        {v.ngayDat ? ngayVtl(v.ngayDat) : ''}
      </td>
      <ODat x={v.ve} />
      <td className="ln m">{v.lanVe.length || ''}</td>
      <td className="dn m" title={v.ngayVe ? ngayDu(v.ngayVe) : undefined}>
        {v.ngayVe ? ngayVtl(v.ngayVe) : ''}
      </td>
      <OCon x={v.thieu} />
      <OCon x={v.con} doDam={doDam} />
      {v.ton == null ? (
        <td
          className="n m z"
          title={
            v.ma.length > 0 ? 'Mã dùng cho nhiều cỡ, tồn không tách được' : 'Chưa gắn mã'
          }
        >
          —
        </td>
      ) : (
        <td className={lop('n', 'm', v.ton === 0 && 'z')}>{soVtl(v.ton)}</td>
      )}
      <td title={v.khongSo ?? VTL_TT_LABEL[v.tt]}>
        <TrangThai tt={v.tt} />
      </td>
    </>
  )
}

/** Sáu tiêu đề con của hai nhóm "Đặt hàng" và "Nhập kho" — đi cùng `OPhai`. */
export function DauDatVe() {
  return (
    <>
      <th title="Đơn nháp không tính">Đã đặt</th>
      <th title="Số đơn đã đặt">Lần</th>
      <th className="vg" title="Ngày đặt gần nhất">
        Ngày
      </th>
      <th>Đã về</th>
      <th title="Số lần hàng về">Lần</th>
      <th className="vg" title="Ngày hàng về gần nhất">
        Ngày
      </th>
    </>
  )
}

/** Bốn tiêu đề cuối, mỗi ô chiếm cả hai hàng tiêu đề — đi cùng `OPhai`. */
export function DauCuoi() {
  return (
    <>
      <th className="rs" rowSpan={2} title="Cần − Đã về">
        Còn
        <br />
        thiếu
      </th>
      <th className="rs" rowSpan={2} title="Cần − Đã đặt, đơn nháp không tính">
        Còn
        <br />
        phải đặt
      </th>
      <th
        className="rs"
        rowSpan={2}
        title="Tồn kho của mã ở mọi lệnh, không trừ vào số thiếu"
      >
        Tồn kho
      </th>
      <th className="rs" rowSpan={2}>
        Tình trạng
      </th>
    </>
  )
}

/** Ô số thường căn phải; null là gạch mờ. */
export function OSo({
  x,
  dam,
  title,
  children,
}: {
  x: number | null
  dam?: boolean
  title?: string
  children?: React.ReactNode
}) {
  const rong = x == null || x === 0
  return (
    <td className={lop('n', 'm', rong && 'z', dam && 'k')} title={title}>
      {soVtl(x)}
      {children}
    </td>
  )
}

const maDu = (v: VtlVatTu) =>
  [
    ...v.ma.map((m) => m.code + (m.spec ? ` (cỡ ${m.spec})` : '')),
    ...v.goiY.map((m) => `≈ ${m.code} (máy gợi ý, chưa ai chọn)`),
  ].join(' + ')

/** Ô mã (cột ghim 1): mã đã chọn (+n khi nhiều mã), mã máy gợi ý in nghiêng, hoặc "—". */
export function OMa({ v }: { v: VtlVatTu }) {
  if (v.ma.length > 0)
    return (
      <th className="g1" title={maDu(v)}>
        {v.ma[0].code}
        {v.ma.length > 1 && <span className="chung"> +{v.ma.length - 1}</span>}
      </th>
    )
  if (v.goiY.length > 0)
    return (
      <th className="g1 gyma" title={maDu(v)}>
        <span className="gy">≈ {v.goiY[0].code}</span>
      </th>
    )
  return (
    <th className="g1" title="Chưa gắn mã vật tư">
      <span className="z">—</span>
    </th>
  )
}

/**
 * Thanh lọc của một tờ: năm ô lọc nối liền có số · nhóm vật tư · ô tìm. Số trên ô
 * do tờ đếm bằng `demVtl` — cùng hàm với số trên tab và chân lưới.
 */
export function ThanhLoc({
  xem,
  setXem,
  tong,
  dem,
  nhom,
  setNhom,
  dsNhom,
  q,
  setQ,
}: {
  xem: Xem
  setXem: (x: Xem) => void
  tong: number
  dem: Record<VtlLoc, number>
  nhom: string
  setNhom: (s: string) => void
  dsNhom: string[]
  q: string
  setQ: (s: string) => void
}) {
  const o = (k: Xem, nhan: string, n: number) => (
    <button
      key={k}
      type="button"
      className="chip"
      aria-pressed={xem === k}
      onClick={() => setXem(k)}
    >
      {nhan} <span className="c">{n}</span>
    </button>
  )
  return (
    <div className="v-fb">
      <span className="cg" role="group" aria-label="Lọc theo tình trạng">
        {o('tat_ca', 'Tất cả', tong)}
        {VTL_LOC.map((k) => o(k, VTL_LOC_LABEL[k], dem[k]))}
      </span>
      <select
        className="sel"
        value={nhom}
        onChange={(e) => setNhom(e.target.value)}
        aria-label="Nhóm vật tư"
      >
        <option value="">Nhóm: tất cả</option>
        {dsNhom.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <span className="day" />
      <OTim q={q} setQ={setQ} nhan="Tìm mã, tên vật tư" />
    </div>
  )
}

/** Ô tìm của thanh lọc. */
export function OTim({
  q,
  setQ,
  nhan,
}: {
  q: string
  setQ: (s: string) => void
  nhan: string
}) {
  return (
    <input
      className="tim"
      type="search"
      value={q}
      onChange={(e) => setQ(e.target.value)}
      placeholder={nhan}
      aria-label={nhan}
    />
  )
}

/** Hàng "không có gì" trong lưới: lý do + việc làm tiếp. */
export function HangRong({
  cot,
  lyDo,
  children,
}: {
  cot: number
  lyDo: string
  children: React.ReactNode
}) {
  return (
    <tr>
      <td colSpan={cot} className="rong">
        <div className="v-rong">
          <div className="ly">{lyDo}</div>
          <div>{children}</div>
        </div>
      </td>
    </tr>
  )
}

/** Chân lưới của hai tờ: số dòng đang bày · số dòng còn thiếu · số dòng còn phải đặt. */
export function ChanLuoi({
  truoc,
  soLoc,
  tong,
  thieu,
  phaiDat,
}: {
  /** Số cột đứng trước cột "Còn thiếu". */
  truoc: number
  soLoc: number
  tong: number
  thieu: number
  phaiDat: number
}) {
  return (
    <tfoot>
      <tr>
        <td colSpan={truoc}>
          <span className="dinh">
            <b>{soLoc}</b>
            {soLoc !== tong && ` / ${tong}`}
            {' vật tư · không cộng dọc vì khác đơn vị'}
          </span>
        </td>
        <td className="n" title="Số dòng đang bày còn thiếu hàng">
          <b>{thieu}</b> dòng
        </td>
        <td className="n" title="Số dòng đang bày còn phải đặt">
          <b>{phaiDat}</b> dòng
        </td>
        <td colSpan={2} />
      </tr>
    </tfoot>
  )
}
