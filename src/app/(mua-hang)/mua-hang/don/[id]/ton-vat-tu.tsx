'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { PoMaterial } from '@/lib/po-material.types'
import { soTon, type TonKhiMua } from '@/lib/ton-khi-mua'
import { dmy } from './don-chung-tu.shared'
import type { DonCtx } from './useDonChungTu'

const TRONG: TonKhiMua = { giu: {}, ve: {} }
const so = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

/**
 * Phần giữ cho lệnh khác + hàng đang về, đọc MỘT lần lúc mở màn (đọc lại khi đổi lệnh) —
 * tính mất ~2 giây nên không gắn vào từng lượt gõ tìm. null = chưa đọc xong hoặc đọc
 * hỏng: chỗ bày phải để trống, không được hiện như "không giữ, không về".
 */
export type DonDeDocTon = Pick<DonCtx, 'header' | 'po' | 'editing'>

export function useTonKhiMua(d: DonDeDocTon): TonKhiMua | null {
  const { header, po, editing } = d
  const lsx = header.poType === 'lsx' ? [header.lsxId, ...header.extraLsxIds].filter(Boolean).join(',') : '' // prettier-ignore
  const khoa = new URLSearchParams(
    Object.entries({ lsx, tru: po?.id ?? '' }).filter(([, v]) => v),
  ).toString()
  const [kq, setKq] = useState<{ khoa: string; r: TonKhiMua } | null>(null)
  useEffect(() => {
    if (!editing) return
    let con = true
    api<Partial<TonKhiMua>>(`/api/dept/supply/po-materials/ton?${khoa}`)
      .then((r) => {
        if (con && r?.giu && r.ve) setKq({ khoa, r: r as TonKhiMua })
      })
      .catch(() => undefined)
    return () => {
      con = false
    }
  }, [khoa, editing])
  return kq?.khoa === khoa ? kq.r : null
}

/**
 * Tồn của mã đã khớp trong hộp dán Excel (28/12/2026) — cùng số với ô tìm vật tư. Báo
 * khi kho đã đủ cho số đang đặt, để khỏi mua trùng. `sl` = null khi ĐVT tờ khác mã.
 */
export function TonTrongHopDan({
  m,
  ton,
  sl,
}: {
  m: PoMaterial
  ton: TonKhiMua | null
  sl: number | null
}) {
  // prettier-ignore
  const s = soTon(m, ton ?? TRONG)
  const du = !!ton && sl != null && sl > 0 && s.khaDung != null && s.khaDung >= sl
  return (
    <span className="text-k-sm block">
      {s.ton == null ? 'Chưa có sổ kho' : `Tồn ${so(s.ton)}`}
      {!ton
        ? ' · đang đọc hàng đang về…'
        : `${s.giu > 0 && s.khaDung != null ? ` · khả dụng ${so(s.khaDung)}` : ''}${s.ve ? ` · đang về ${so(s.ve.qty)}${s.ve.don ? ` (${s.ve.don})` : ''}` : ''}`}{' '}
      {m.unit}
      {du && <b className="k-t-warn block">Kho đang đủ, xem lại trước khi đặt</b>}
    </span>
  )
}

/** Một dòng kết quả tìm vật tư: bên trái nhận ra ĐÚNG mã, bên phải còn bao nhiêu. */
export function DongTimVatTu({
  m,
  ton,
  daCo,
  gia,
}: {
  m: PoMaterial
  ton: TonKhiMua | null
  daCo: boolean
  /** Giá sẽ điền sẵn lên dòng nếu chọn mã này. */
  gia: number | null
}) {
  const s = soTon(m, ton ?? TRONG)
  const quyCach = m.spec || m.last_line?.spec || m.last_line?.dimension_text
  const chiTiet = [
    m.material_grade || m.last_line?.material_grade,
    m.finish || m.last_line?.finish,
    m.kg_per_m != null && `${so(m.kg_per_m)} kg/m`,
    m.default_bar_length_m != null && `cây ${so(m.default_bar_length_m)} m`,
    m.pack_size != null &&
      m.pack_unit &&
      `1 ${m.pack_unit} = ${so(m.pack_size)} ${m.unit}`,
    m.group_name,
  ].filter(Boolean)
  return (
    <span className="tvt">
      <span className="tvt-trai">
        <span className="tvt-ten">
          <b>{m.code}</b> {m.name}
        </span>
        <span className="tvt-qc">
          {quyCach ? <b>{quyCach}</b> : <i>chưa có quy cách</i>}
          {chiTiet.length > 0 && <span> · {chiTiet.join(' · ')}</span>}
        </span>
        <span className="tvt-qc">
          {gia != null ? `Giá gần nhất ${so(gia)}` : 'Chưa có giá mua'}
          {ton && s.giu > 0 && ` · lệnh khác cần ${so(s.giu)}`}
          {s.ve?.eta && ` · về ${dmy(s.ve.eta)}`}
        </span>
        {daCo && (
          <strong className="tvt-co">Đã có trên đơn — chọn sẽ thêm một dòng mới</strong>
        )}
      </span>
      {s.ton == null ? (
        <span className="tvt-chua">chưa có sổ kho</span>
      ) : (
        <span className="tvt-so">
          <small>Tồn</small>
          <b>{so(s.ton)}</b>
        </span>
      )}
      {s.ton != null && (
        <span className={`tvt-so ${!ton ? '' : (s.khaDung ?? 0) > 0 ? 'co' : 'het'}`}>
          <small>Khả dụng</small>
          <b>{ton && s.khaDung != null ? so(s.khaDung) : '…'}</b>
        </span>
      )}
      <span className="tvt-so">
        <small>Đang về</small>
        <b>{!ton ? '…' : s.ve ? so(s.ve.qty) : '—'}</b>
      </span>
      <span className="tvt-dvt">{m.unit}</span>
    </span>
  )
}
