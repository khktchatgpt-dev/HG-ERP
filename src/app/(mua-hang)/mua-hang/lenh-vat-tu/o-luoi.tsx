'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  CHE_DO,
  CHE_DO_LABEL,
  LOC_TRONG_TAT_CA,
  type CheDo,
  type CotXep,
  type DemVe,
  type LocHen,
  type Xep,
} from '@/lib/che-do-vat-tu'
import type { NguoiDem } from '@/lib/nguoi-mua-vat-tu'
import {
  soVtl,
  VTL_LOC_AN_KHI_0,
  VTL_LOC_LABEL,
  VTL_TT_LABEL,
  VTL_VIEC,
  VTL_VIEC_LABEL,
  type VtlLoc,
  type VtlTT,
  type VtlViec,
} from '@/lib/vat-tu-theo-lenh'
import { lop, type Xem } from './vtl.shared'

/** VẬT TƯ THEO LỆNH — ô lưới và hook nhỏ dùng chung các màn của khu. CSS ở `vtl.css`. */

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

/**
 * BÀN PHÍM trên lưới (bản rà 8 bước 8): ↑ ↓ đưa con trỏ qua các hàng đang bày · Space tick
 * hàng đang trỏ · Enter mở trang của nó · "/" nhảy vào ô tìm (Esc ở ô tìm trả bàn phím về
 * lưới). Đang gõ trong một ô nhập thì mọi phím thuộc về ô đó; nút, liên kết đang giữ tiêu
 * điểm tự lo Enter / Space của chúng. `ids` là id các hàng theo đúng thứ tự trên lưới.
 */
export function usePhimLuoi({
  bat,
  ids,
  tro,
  tuDau,
  setTro,
  mo,
  tick,
}: {
  bat: boolean
  ids: string[]
  tro: string | null
  /** Chưa trỏ hàng nào thì đi từ hàng này (hàng của vật tư vừa xem) thay vì từ đầu lưới. */
  tuDau?: string | null
  setTro: (id: string) => void
  mo: (id: string) => void
  tick?: (id: string) => void
}) {
  useEffect(() => {
    if (!bat) return
    const nghe = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      const t = e.target instanceof HTMLElement ? e.target : null
      const dangGo = !!t?.closest('input, textarea, select, [contenteditable="true"]')
      if (e.key === '/') {
        if (dangGo) return
        e.preventDefault()
        document.querySelector<HTMLInputElement>('.vtl .v-fb .tim')?.focus()
        return
      }
      if (dangGo) {
        if (e.key === 'Escape' && t?.matches('.tim')) t.blur()
        return
      }
      if ((e.key === 'Enter' || e.key === ' ') && t?.closest('a, button, summary')) return
      const i = ids.indexOf(tro ?? tuDau ?? '')
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (ids.length === 0) return
        e.preventDefault()
        const k =
          i < 0
            ? 0
            : e.key === 'ArrowDown'
              ? Math.min(i + 1, ids.length - 1)
              : Math.max(i - 1, 0)
        setTro(ids[k])
        return
      }
      if (i < 0) return
      if (e.key === 'Enter') {
        e.preventDefault()
        mo(ids[i])
      } else if (e.key === ' ' && tick) {
        e.preventDefault()
        tick(ids[i])
      }
    }
    window.addEventListener('keydown', nghe)
    return () => window.removeEventListener('keydown', nghe)
  }, [bat, ids, tro, tuDau, setTro, mo, tick])
  // Hàng đang trỏ luôn nằm trong khung lưới (`scroll-margin` của `tr.kp` chừa đầu, chân dính).
  useEffect(() => {
    if (!tro) return
    for (const el of document.querySelectorAll<HTMLElement>('.vtl .v-luoi tr[data-h]'))
      if (el.dataset.h === tro) {
        el.scrollIntoView({ block: 'nearest' })
        break
      }
  }, [tro])
}

const CHAM: Record<VtlTT, string> = {
  chua_don: 'stop',
  chua_don_co_ton: 'wait',
  don_nhap: 'wait',
  dat_thieu: 'stop',
  // Chưa gắn mã: chưa biết đã đặt hay chưa — chấm rỗng, không đỏ.
  chua_ma: '',
  cho_ve: 'run',
  du: 'done',
  khong_so: '',
  khong_dat: '',
}

export function TrangThai({ tt }: { tt: VtlTT }) {
  return (
    <>
      <span className={lop('cham', CHAM[tt])} />
      {VTL_TT_LABEL[tt]}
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

const GOI_CHE_DO: Record<CheDo, string> = {
  dat: 'Vật tư đã có mã kho mà số đặt trên đơn đã gửi chưa đủ số cần — xếp thiếu nhiều nhất trước',
  ma: 'Vật tư chưa gắn mã kho — chưa dò được đơn nên chưa biết đã đặt hay chưa',
  ve: 'Vật tư còn hàng chưa về: mỗi vật tư trên mỗi đơn đã gửi là một dòng, gom theo nhà cung cấp, trễ nhiều nhất trước',
  tat: 'Mọi vật tư, đủ cột cần · đặt · về',
}

/**
 * Thanh CHẾ ĐỘ XEM của màn Vật tư (bản rà 8 bước 3): bốn chế độ nối liền có số · nhóm vật
 * tư · (chỉ ở Tất cả) ô tình trạng · ô "Trễ hẹn" · ô tìm. Số trên từng chế độ là số VẬT TƯ
 * của tờ đang xem, màn đếm bằng `demHang` / `demDongVe` — cùng số với màn Tổng quan.
 */
export function ThanhCheDo({
  cheDo,
  setCheDo,
  dem,
  xem,
  setXem,
  demLoc,
  nhom,
  setNhom,
  dsNhom,
  q,
  setQ,
  nhanTim = 'Tìm mã, tên vật tư',
  tre,
  mua,
  duBu,
}: {
  cheDo: CheDo
  setCheDo: (c: CheDo) => void
  dem: Record<CheDo, number>
  xem: Xem
  setXem: (x: Xem) => void
  demLoc: Record<VtlLoc, number>
  nhom: string
  setNhom: (s: string) => void
  dsNhom: string[]
  q: string
  setQ: (s: string) => void
  nhanTim?: string
  /** Ô "Trễ hẹn": chỉ vật tư có đơn đã quá ngày hẹn giao. Bỏ trống thì thanh không có ô này. */
  tre?: { bat: boolean; n: number; doi: () => void }
  /** Ô "Người mua" (bản rà 8 bước 4). Bỏ trống, hoặc lệnh chưa có ai phụ trách đơn nào, thì không có ô. */
  mua?: { chon: string | null; ds: NguoiDem[]; doi: (m: string | null) => void }
  /** Ô "Tồn kho đủ bù" — chỉ ở chế độ Cần đặt (bản rà 8 bước 6). */
  duBu?: { bat: boolean; n: number; doi: () => void }
}) {
  return (
    <div className="v-fb">
      <span className="cg" role="group" aria-label="Chế độ xem">
        {/* "Gắn mã" chỉ hiện khi còn vật tư chưa có mã (hoặc đang xem nó). */}
        {CHE_DO.filter((c) => c !== 'ma' || dem.ma > 0 || cheDo === 'ma').map((c) => (
          <button
            key={c}
            type="button"
            className="chip"
            aria-pressed={cheDo === c}
            title={GOI_CHE_DO[c]}
            onClick={() => setCheDo(c)}
          >
            {CHE_DO_LABEL[c]} <span className="c">{dem[c]}</span>
          </button>
        ))}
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
      {cheDo === 'tat' && (
        <select
          className="sel"
          value={xem}
          onChange={(e) => setXem(e.target.value as Xem)}
          aria-label="Tình trạng"
        >
          <option value="tat_ca">Tình trạng: tất cả</option>
          {LOC_TRONG_TAT_CA.filter(
            (k) => !VTL_LOC_AN_KHI_0.includes(k) || demLoc[k] > 0 || xem === k,
          ).map((k) => (
            <option key={k} value={k}>
              {`${VTL_LOC_LABEL[k]} (${demLoc[k]})`}
            </option>
          ))}
        </select>
      )}
      {mua && <ChonNguoiMua {...mua} />}
      {duBu && (duBu.n > 0 || duBu.bat) && (
        <button
          type="button"
          className="chip le"
          aria-pressed={duBu.bat}
          title="Chỉ vật tư còn phải đặt mà tồn kho của mã đủ bù phần chưa đặt. Tồn là của mọi lệnh, chưa giữ riêng cho lệnh này"
          onClick={duBu.doi}
        >
          Tồn kho đủ bù <span className="c">{duBu.n}</span>
        </button>
      )}
      {tre && (tre.n > 0 || tre.bat) && (
        <button
          type="button"
          className="chip le"
          aria-pressed={tre.bat}
          title="Chỉ vật tư có đơn đã quá ngày hẹn giao mà chưa về đủ"
          onClick={tre.doi}
        >
          <span className="cham stop" />
          Trễ hẹn <span className="c">{tre.n}</span>
        </button>
      )}
      <span className="day" />
      <OTim q={q} setQ={setQ} nhan={nhanTim} />
    </div>
  )
}

/**
 * Ô chọn NGƯỜI MUA (bản rà 8 bước 4): mỗi người kèm số hàng của họ trên thứ đang xem; số
 * của từng người cộng "Chưa ai" bằng tổng. Lệnh chưa có đơn nào ghi người phụ trách thì
 * không có gì để chọn — ô không hiện.
 */
export function ChonNguoiMua({
  chon,
  ds,
  doi,
}: {
  chon: string | null
  ds: NguoiDem[]
  doi: (m: string | null) => void
}) {
  if (!chon && !ds.some((x) => x.khoa !== 'chua_ai')) return null
  return (
    <select
      className="sel"
      value={chon ?? ''}
      onChange={(e) => doi(e.target.value || null)}
      aria-label="Người mua"
      title="Người phụ trách đơn gần nhất của vật tư; vật tư chưa có đơn nằm ở Chưa ai"
    >
      <option value="">Người mua: tất cả</option>
      {ds.map((x) => (
        <option key={x.khoa} value={x.khoa}>
          {`${x.ten} (${x.n})`}
        </option>
      ))}
    </select>
  )
}

/**
 * Hàng ĐƠN dưới thanh chế độ — chỉ ở chế độ Hàng về: đơn trễ hẹn · đơn chưa ghi ngày hẹn.
 * Đếm theo MÃ ĐƠN (`demDongVe`) — cùng số với hai ô đơn của màn Tổng quan. Bấm lại ô đang
 * chọn là bỏ lọc.
 */
export function ThanhDon({
  hen,
  setHen,
  dem,
}: {
  hen: LocHen
  setHen: (h: LocHen) => void
  dem: Pick<DemVe, 'don' | 'donTre' | 'donChuaHen'>
}) {
  const o = (k: LocHen, nhan: string, n: number, cham: string, goi: string) => (
    <button
      type="button"
      className="chip"
      aria-pressed={hen === k}
      title={goi}
      onClick={() => setHen(hen === k ? 'tat_ca' : k)}
    >
      <span className={lop('cham', cham)} />
      {nhan} <span className="c">{n}</span>
    </button>
  )
  return (
    <div className="v-vl" role="group" aria-label="Lọc đơn theo ngày hẹn">
      <span className="cap">Đơn</span>
      <button
        type="button"
        className="chip"
        aria-pressed={hen === 'tat_ca'}
        title="Mọi đơn đã gửi còn hàng chưa về"
        onClick={() => setHen('tat_ca')}
      >
        Tất cả <span className="c">{dem.don}</span>
      </button>
      {o('tre', 'Trễ hẹn', dem.donTre, 'stop', 'Đơn đã quá ngày hẹn giao mà chưa về đủ')}
      {o(
        'chua_hen',
        'Chưa ghi hẹn',
        dem.donChuaHen,
        'wait',
        'Đơn đang chờ hàng mà chưa ghi ngày hẹn về',
      )}
    </div>
  )
}

/**
 * Tiêu đề cột BẤM ĐƯỢC để xếp. Bấm lần đầu xếp theo chiều tự nhiên của cột (số: lớn trước;
 * chữ, ngày hẹn: nhỏ / sớm trước), lần hai đảo chiều, lần ba về thứ tự mặc định của chế độ.
 */
export function ThXep({
  cot,
  xep,
  bam,
  className,
  title,
  rowSpan,
  children,
}: {
  cot: CotXep
  xep: Xep | null
  bam: (cot: CotXep) => void
  className?: string
  title?: string
  rowSpan?: number
  children: React.ReactNode
}) {
  const dang = xep?.cot === cot ? xep : null
  return (
    <th
      className={lop(className, 'xs', dang && 'dx')}
      rowSpan={rowSpan}
      title={title}
      aria-sort={dang ? (dang.giam ? 'descending' : 'ascending') : undefined}
    >
      <button type="button" className="xb" onClick={() => bam(cot)}>
        {children}
        {dang && (
          <span className="mt" aria-hidden>
            {dang.giam ? '▼' : '▲'}
          </span>
        )}
      </button>
    </th>
  )
}

const CHAM_VIEC: Record<VtlViec, string> = {
  dat_them: 'stop',
  gui_nhap: 'wait',
  xem_ton: 'wait',
}

/**
 * Hàng VIỆC dưới thanh lọc — chỉ hiện khi đang ở ô "Còn phải đặt" (bản rà 8 bước 1): ba
 * việc của người mua, cộng lại bằng số của ô. Bấm lại việc đang chọn là bỏ lọc việc.
 */
export function ThanhViec({
  viec,
  setViec,
  dem,
  tong,
}: {
  viec: VtlViec | null
  setViec: (k: VtlViec | null) => void
  dem: Record<VtlViec, number>
  tong: number
}) {
  return (
    <div className="v-vl" role="group" aria-label="Việc trong ô Còn phải đặt">
      <span className="cap">Việc</span>
      <button
        type="button"
        className="chip"
        aria-pressed={viec == null}
        onClick={() => setViec(null)}
      >
        Cả ba <span className="c">{tong}</span>
      </button>
      {VTL_VIEC.map((k) => (
        <button
          key={k}
          type="button"
          className="chip"
          aria-pressed={viec === k}
          onClick={() => setViec(viec === k ? null : k)}
        >
          <span className={lop('cham', CHAM_VIEC[k])} />
          {VTL_VIEC_LABEL[k]} <span className="c">{dem[k]}</span>
        </button>
      ))}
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
