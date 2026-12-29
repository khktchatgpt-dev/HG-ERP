'use client'

import { useState } from 'react'
import { giongDonTruoc, type DauDonInfo } from '@/lib/dau-don-mua'
import { tenNganNcc } from '@/lib/goi-y-ncc'
import { ChonNhom, khop } from '../../_erp/chon-nhom'
import { gon, TinHangMuc } from './o-cho-viec'
import { sangOKe } from './toi-o'
import type { DonCtx } from './useDonChungTu'

/**
 * DÒNG THÔNG TIN dưới các ô: trái = việc (khách, hàng, lệnh gộp), giữa = nhà cung cấp
 * (còn mấy đơn chưa về, điều khoản lần trước), phải = mở thêm ô. Đơn còn trống thì hai
 * chỗ ấy là nút chọn nhanh.
 */
export function DongTin({
  d,
  info,
  mo,
  onMo,
  daCo,
}: {
  d: DonCtx
  info: DauDonInfo | null
  mo: boolean
  onMo: () => void
  /** Các ô đang ẩn mà có giá trị — nói ra trên nút, không để giấu. */
  daCo: string[]
}) {
  return (
    <div className="ddm-tin">
      <div>
        <Viec d={d} info={info} />
      </div>
      <Ncc d={d} info={info} />
      <button
        type="button"
        className="ddm-lk"
        aria-expanded={mo}
        title="Ghi chú, số hợp đồng, hoá đơn, chữ ký, chiết khấu"
        onClick={onMo}
      >
        {mo ? 'Bớt ô' : `Thêm ô${daCo.length ? ` (đã có ${daCo.join(', ')})` : ''}`}
      </button>
    </div>
  )
}

export function Viec({ d, info }: { d: DonCtx; info: DauDonInfo | null }) {
  const { header, p } = d
  const [gopMo, setGopMo] = useState(false)
  if (header.poType === 'standalone')
    return <TinHangMuc header={header} hangMuc={d.hangMuc} />
  if (!header.lsxId) {
    const ds = (info?.sapXuat ?? []).filter((x) => p.lsxs.some((l) => l.id === x.id))
    if (ds.length === 0) return <span>Chọn lệnh sản xuất hoặc hạng mục để bắt đầu.</span>
    return (
      <>
        <span>Sắp xuất:</span>
        {ds.map((x) => (
          <button
            key={x.id}
            type="button"
            className="ddm-nhanh"
            title={`Xuất ${x.xuat.slice(0, 10).split('-').reverse().join('/')}`}
            onClick={() => {
              d.chonLenh(x.id)
              sangOKe('Cho việc')
            }}
          >
            {x.code}
          </button>
        ))}
      </>
    )
  }
  const khach = info?.lenh?.khach || p.lsxs.find((l) => l.id === header.lsxId)?.customer_name // prettier-ignore
  const chu = [khach, info?.lenh?.sp].filter(Boolean).join(', ')
  return (
    <>
      <span className="ddm-dai" title={chu}>
        {chu}
      </span>
      {header.extraLsxIds.map((id) => (
        <button
          key={id}
          type="button"
          title="Bỏ lệnh này khỏi đơn"
          className="ddm-nhanh"
          onClick={() => d.toggleExtraLsx(id, false)}
        >
          {p.lsxs.find((l) => l.id === id)?.code ?? '?'} ×
        </button>
      ))}
      {gopMo ? (
        <ChonNhom
          label="Gộp thêm lệnh"
          value=""
          text=""
          placeholder="Gõ số lệnh…"
          listWidth={360}
          nhom={(q) => [
            {
              title: 'Lệnh sản xuất đang chạy',
              rows: d.lsxOptions
                .filter(
                  (o) =>
                    o.value !== header.lsxId && !header.extraLsxIds.includes(o.value),
                )
                .filter((o) => !q || khop(q, o.label, o.hint)),
            },
          ]}
          onPick={(v) => {
            d.toggleExtraLsx(v, true)
            setGopMo(false)
          }}
        />
      ) : (
        <button
          type="button"
          className="ddm-lk"
          title="Một đơn mua cho nhiều lệnh"
          onClick={() => setGopMo(true)}
        >
          + gộp lệnh
        </button>
      )}
    </>
  )
}

function Ncc({ d, info }: { d: DonCtx; info: DauDonInfo | null }) {
  const { header, setHeader, supplierOpt, p } = d
  if (!header.supplierId) {
    const ds = (info?.hayDat ?? []).filter((x) =>
      p.suppliers.some((s) => s.id === x.id && s.can_order !== false),
    )
    if (ds.length === 0) return null
    return (
      <div>
        <span>Hay đặt:</span>
        {ds.map((x) => (
          <button
            key={x.id}
            type="button"
            className="ddm-nhanh"
            title={`${x.name}, ${x.n} đơn đã lập`}
            onClick={() => {
              d.chonNcc(x.id)
              sangOKe('Nhà cung cấp')
            }}
          >
            {tenNganNcc(x.name)}
          </button>
        ))}
      </div>
    )
  }
  if (supplierOpt?.can_order === false)
    return (
      <div className="text-[var(--stop)]">
        NCC đang khoá đặt hàng
        {supplierOpt.lock_reason ? `: ${supplierOpt.lock_reason}` : ''} — chọn nhà cung
        cấp khác
      </div>
    )
  // Hồ sơ NCC — trước 27/12/2026 nằm ở hàng "Tiền tệ · Số HĐ", dựng lại đầu đơn thì rơi mất.
  const hoSo = [
    supplierOpt?.lead_time_days != null && `giao ${supplierOpt.lead_time_days} ngày`,
    supplierOpt?.payment_terms && `thanh toán ${supplierOpt.payment_terms}`,
  ].filter(Boolean)
  const tinHoSo = hoSo.length > 0 && (
    <span className="ddm-dai" title={`Hồ sơ NCC: ${hoSo.join(', ')}`}>
      Hồ sơ: {hoSo.join(', ')}
    </span>
  )
  if (!info?.ncc) return tinHoSo ? <div>{tinHoSo}</div> : null
  const { mo, cuoi } = info.ncc
  const tien = mo.tien.map((t) => gon(t.v, t.currency)).join(' + ')
  return (
    <div>
      <span>
        {mo.n > 0 ? (
          <>
            Chưa về{' '}
            <b>
              {mo.n} đơn{tien && `, ${tien}`}
            </b>
          </>
        ) : (
          'Không còn đơn nào chưa về'
        )}
      </span>
      {tinHoSo}
      {cuoi &&
        (giongDonTruoc(header, cuoi) ? (
          <span className="text-[var(--done)]">Điều khoản giống {cuoi.code}</span>
        ) : (
          <button
            type="button"
            className="ddm-lk"
            title="Chép thuế và năm điều khoản của đơn gần nhất với nhà cung cấp này"
            onClick={() => {
              d.markDirty('vat')
              setHeader((h) => ({
                ...h,
                vat: cuoi.vat ?? 0,
                inclVat: cuoi.incl,
                terms: { ...cuoi.terms },
              }))
            }}
          >
            Lấy điều khoản từ {cuoi.code}
          </button>
        ))}
    </div>
  )
}
