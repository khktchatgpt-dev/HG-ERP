'use client'

import Link from 'next/link'
import { useRouterBao } from '@/lib/tai-trang'
import { CHUA_AI } from '@/lib/nguoi-mua-vat-tu'
import { soVtl, type VtlVatTu } from '@/lib/vat-tu-theo-lenh'
import { HangRong } from '../../o-luoi'
import { duongVatTu, lop } from '../../vtl.shared'
import { ghiVuaMo, type VatTuCtx } from './useVatTu'

/**
 * Ô và hàng DÙNG CHUNG ba lưới của màn Vật tư (`luoi-vat-tu` Tất cả · Gắn mã,
 * `luoi-can-dat`, `luoi-hang-ve`) — bản rà 8 bước 3. Một vật tư trông như nhau ở cả ba
 * chế độ: cùng ô Mã (có nút "Gắn mã" khi chưa có mã), cùng ô tên, cùng cách mở trang.
 */

const maDu = (v: VtlVatTu) =>
  [
    ...v.ma.map((m) => m.code + (m.spec ? ` (cỡ ${m.spec})` : '')),
    ...v.goiY.map((m) => `≈ ${m.code} (máy gợi ý, chưa ai chọn)`),
  ].join(' + ')

/**
 * Một hàng bấm được: cả hàng là lối mở TRANG của vật tư, mang theo bộ lọc, chế độ và cột
 * đang xếp — nút trước / sau ở trang đó đi đúng thứ tự đang bày. `tro` = hàng đang được
 * trỏ tới (đang mở dải gắn mã, không thì hàng vừa xem). `id` là id của HÀNG trên lưới
 * (dòng bảng kê, vật tư, hay dòng Hàng về) — con trỏ bàn phím đi theo id này; `kp` = hàng
 * đang được bàn phím trỏ.
 */
export function useHangVt(d: VatTuCtx, v: VtlVatTu, id: string) {
  const router = useRouterBao()
  const href = duongVatTu(d.lenh.id, v.key, d.locUrl)
  return {
    href,
    tro: (d.gm.dangMo ?? d.vua) === v.key,
    kp: d.phim === id,
    tr: {
      'data-h': id,
      onClickCapture: () => ghiVuaMo(d.lenh.id, v.key),
      onClick: (e: React.MouseEvent<HTMLTableRowElement>) => {
        // Bấm vào liên kết / ô chọn thì để chúng tự lo; còn lại cả hàng là lối mở trang vật tư.
        if ((e.target as HTMLElement).closest('a, input, label, button')) return
        router.push(href)
      },
    },
  }
}

/** Ô chọn dòng đầu hàng (người soạn được đơn mua). */
export function OChon({ v, ten, d }: { v: VtlVatTu; ten: string; d: VatTuCtx }) {
  return (
    <td className="g0">
      <input
        type="checkbox"
        className="ck"
        checked={d.tick.has(v.key)}
        onChange={() => d.doiTick(v.key)}
        aria-label={`Chọn ${ten}`}
      />
    </td>
  )
}

/**
 * Ô MÃ. Vật tư chưa có mã: với người soạn được đơn mua và có dòng bảng kê để ghi thì ô là
 * nút "Gắn mã" (bản rà 8 bước 2 — mở dải gắn mã dưới thanh lọc); không thì nói vì sao.
 */
export function OMa({ v, ten, d }: { v: VtlVatTu; ten: string; d: VatTuCtx }) {
  const gm = d.gm
  // null = vật tư đã có mã. Có dòng bảng kê để ghi thì ô Mã là nút; không thì nói vì sao.
  const dich = gm.dichCua(v.key)
  if (v.ma.length > 0)
    return (
      <th className="g1" title={maDu(v)}>
        {v.ma[0].code}
        {v.ma.length > 1 && <span className="chung"> +{v.ma.length - 1}</span>}
      </th>
    )
  if (d.duocSua && dich?.duoc)
    return (
      <th className="g1 gma">
        <button
          type="button"
          className="lk"
          data-gm={v.key}
          aria-expanded={gm.dangMo === v.key}
          aria-label={`Gắn mã kho cho ${ten}`}
          title={
            v.goiY.length > 0
              ? `Chưa gắn mã kho — máy gợi ý ${v.goiY.map((m) => m.code).join(', ')}. Bấm để chọn mã`
              : 'Chưa gắn mã kho nên chưa dò được đơn. Bấm để chọn mã'
          }
          onClick={() => gm.moGan(v.key)}
        >
          Gắn mã
          {v.goiY.length > 0 && <span className="gy"> ≈</span>}
        </button>
      </th>
    )
  if (v.goiY.length > 0)
    return (
      <th className="g1 gyma" title={maDu(v)}>
        <span className="gy">≈ {v.goiY[0].code}</span>
      </th>
    )
  return (
    <th
      className="g1 chuagan"
      title={
        dich && !dich.duoc && d.duocSua
          ? dich.lyDo
          : 'Dòng bảng kê chưa gắn mã kho — chưa dò được đơn'
      }
    >
      chưa gắn
    </th>
  )
}

/** Ô VẬT TƯ: tên (liên kết sang trang vật tư) · quy cách mờ · nhãn "n SP" khi dùng chung. */
export function OTen({
  v,
  ten,
  quyCach,
  href,
}: {
  v: VtlVatTu
  ten: string
  quyCach: string | null
  href: string
}) {
  const sp = [...new Set(v.phepTinh.map((p) => p.sp_ten))]
  return (
    <td className="g2" title={[ten, quyCach].filter(Boolean).join(' · ')}>
      <span className="vtn">
        <Link className="lk ten" href={href}>
          {ten}
        </Link>
        {quyCach && <span className="qc2">{quyCach}</span>}
        {v.soSp > 1 && (
          <span className="chung" title={`Dùng chung: ${sp.join(' · ')}`}>
            {v.soSp} SP
          </span>
        )}
      </span>
    </td>
  )
}

/** Ô ĐÃ ĐẶT: số trên đơn đã gửi; đơn nháp không tính, nói ở title. */
export function ODat({ v }: { v: VtlVatTu }) {
  const goi = v.nhap > 0 ? `Đơn còn nháp ${soVtl(v.nhap)}, chưa tính` : undefined
  return (
    <td className={lop('n', 'm', v.dat <= 0 && 'z')} title={goi}>
      {v.dat > 0 ? soVtl(v.dat) : '—'}
    </td>
  )
}

/** Ô CHƯA ĐẶT: đỏ chỉ khi người mua phải lên đơn ngay; kho có tồn / đơn nháp thì đậm thường. */
export function OChuaDat({ v }: { v: VtlVatTu }) {
  const doDam = v.tt === 'chua_don' || v.tt === 'dat_thieu'
  return (
    <td
      className={lop('n', 'm', doDam ? 'pd' : v.tt !== 'chua_ma' && 'k')}
      title={
        v.tt === 'chua_ma'
          ? 'Chưa gắn mã kho nên chưa dò được đơn — số này mới là số cần'
          : undefined
      }
    >
      {v.con ? soVtl(v.con) : ''}
    </td>
  )
}

/** Ô TỒN KHO: tồn của mã ở mọi lệnh — chỉ để tham khảo. */
export function OTon({ v }: { v: VtlVatTu }) {
  if (v.ton == null)
    return (
      <td
        className="n m z"
        title={
          v.ma.length > 0 ? 'Mã dùng cho nhiều cỡ, tồn không tách được' : 'Chưa gắn mã'
        }
      >
        —
      </td>
    )
  return <td className={lop('n', 'm', v.ton === 0 && 'z')}>{soVtl(v.ton)}</td>
}

/**
 * Lưới rỗng vì người mua đang chọn không có hàng nào ở thứ đang xem (bản rà 8 bước 4): nói
 * đúng vậy và cho mở lại phần của mọi người — không để người dùng tưởng lệnh hết việc.
 */
export function RongNguoiMua({
  d,
  cot,
  gi = 'vật tư',
}: {
  d: VatTuCtx
  cot: number
  gi?: string
}) {
  const ten = d.dsMua.find((x) => x.khoa === d.mua)?.ten ?? 'Người đang chọn'
  return (
    <HangRong
      cot={cot}
      lyDo={
        d.mua === CHUA_AI
          ? `Không có ${gi} nào chưa có người mua ở đây.`
          : `${ten} không có ${gi} nào ở đây.`
      }
    >
      <button type="button" className="lk" onClick={() => d.setMua(null)}>
        Xem của mọi người
      </button>
    </HangRong>
  )
}
