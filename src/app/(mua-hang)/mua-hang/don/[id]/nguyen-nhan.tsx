'use client'

import { Fragment } from 'react'
import Link from 'next/link'
import { Combobox, Tick } from '@/components/kit'
import { ADJ_CAUSES, causeLabel, causeShowsLsx } from '@/lib/po-adjust-cause'
import { dmyAt } from './don-chung-tu.shared'
import type { DonCtx } from './useDonChungTu'

/** Lần đổi gần nhất của đơn khách thuộc lệnh — page nạp, hộp bày để đối chiếu. */
export type LsxLastChange = { order_code: string; at: string; note: string | null }

/**
 * "VÌ SAO SỬA" (0227, chốt 07/10/2026; 29/12/2026 rời hộp Áp dụng sang khung cạnh bảng).
 *
 * Chọn đúng một nguyên nhân cố định; "Khách đổi đơn" bắt chỉ ra lệnh (gợi ý từ lệnh đơn
 * đang gắn, đơn gắn một lệnh thì chọn sẵn); ghi chú ≥ 5 ký tự. `bao` = đã bấm Lưu mà
 * còn thiếu: câu chặn (cùng hàm `causeBlock`) hiện ngay dưới ô đó.
 */
export function NguyenNhanField({ d, bao }: { d: DonCtx; bao: boolean }) {
  const { nn, adjLinkedLsx: linked, lsxOptions, lsxLastChange } = d
  const picked = nn.pickedLsx(linked)
  const block = bao ? nn.block(linked) : null
  const toggle = (id: string, on: boolean) =>
    nn.setLsx(
      on ? [...picked.filter((x) => x !== id), id] : picked.filter((x) => x !== id),
    )
  // Lệnh chọn thêm ngoài danh sách gắn đơn (đơn chưa gắn lệnh, hoặc lệnh khác).
  const extra = picked.filter((id) => !linked.includes(id))
  const labelOf = (id: string) => lsxOptions.find((o) => o.value === id)
  const chan = (o: 'cause' | 'lsx' | 'note') =>
    block?.field === o && (
      <p className="nnl-chan" role="alert">
        {block.text}
      </p>
    )

  const lenh = (
    <div className="nnl-lenh">
      {[...linked, ...extra].map((id) => {
        const o = labelOf(id)
        const ch = lsxLastChange[id]
        return (
          <div key={id}>
            <Tick
              checked={picked.includes(id)}
              onChange={(on) => toggle(id, on)}
              label={`Chọn lệnh ${o?.label ?? id}`}
            />
            <span className="min-w-0">
              {o?.label ?? 'lệnh đã đóng'}
              {ch && (
                <small>
                  {ch.order_code} đổi gần nhất {dmyAt(ch.at)}
                  {ch.note ? `: ${ch.note}` : ''}
                </small>
              )}
            </span>
          </div>
        )
      })}
      {linked.length === 0 && 'Đơn mua này chưa gắn lệnh.'}
      <Combobox
        label="Thêm lệnh khác"
        value=""
        onChange={(v) => v && toggle(v, true)}
        emptyLabel={linked.length ? 'Thêm lệnh khác' : 'Chọn lệnh'}
        placeholder="Gõ số lệnh hoặc tên khách"
        options={lsxOptions.filter((o) => !picked.includes(o.value))}
      />
      {chan('lsx')}
    </div>
  )

  return (
    <>
      <fieldset className="nnl" aria-label="Nguyên nhân">
        {ADJ_CAUSES.map((c) => (
          <Fragment key={c.key}>
            <label title={c.hint}>
              <input
                type="radio"
                name="adj-cause"
                checked={nn.cause === c.key}
                onChange={() => nn.setCause(c.key)}
              />
              {c.label}
            </label>
            {nn.cause === c.key && causeShowsLsx(c.key) && lenh}
          </Fragment>
        ))}
      </fieldset>
      {chan('cause')}
      <textarea
        className="nnl-gc"
        aria-label="Ghi chú điều chỉnh"
        value={nn.note}
        onChange={(e) => nn.setNote(e.target.value)}
        placeholder={
          nn.cause === 'khach_doi'
            ? 'Ghi chú, ví dụ: khách giảm 86 bộ, đã báo NCC qua Zalo'
            : 'Ghi chú, ví dụ: NCC báo tăng giá từ 25/12'
        }
      />
      {chan('note')}
    </>
  )
}

/** Nhãn nguyên nhân + lệnh của một lần điều chỉnh — dùng ở bảng phát sinh và dòng thời gian. */
export function causeText(a: {
  cause?: string | null
  lsx?: { code: string }[]
}): string {
  const lsx = a.lsx ?? []
  return `${causeLabel(a.cause)}${lsx.length ? ` theo ${lsx.map((l) => l.code).join(', ')}` : ''}`
}

/** Màu chấm theo nguyên nhân — chỉ để nhận ra nhanh; chữ tự nói đủ ý. */
const CAUSE_DOT: Record<string, string> = {
  khach_doi: 'var(--act)',
  ncc_doi: 'var(--warn)',
  ky_thuat: 'var(--ink-2)',
  nhap_sai: 'var(--stop)',
  khac: 'var(--ink-3)',
}

/**
 * Ô NGUYÊN NHÂN của bảng phát sinh (artboard 2): nhãn có chấm + lệnh mà lần sửa
 * theo (bấm sang trang lệnh) + mã đơn khách của lệnh. Bản ghi cũ: "Chưa phân loại".
 */
export function NguyenNhanCell({
  a,
}: {
  a: { cause?: string | null; lsx?: { id: string; code: string; orders: string[] }[] }
}) {
  const dot = a.cause ? CAUSE_DOT[a.cause] : undefined
  return (
    <span className="grid gap-0.5">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="inline-block size-2 rounded-full"
          style={dot ? { background: dot } : { border: '1px dashed var(--ink-3)' }}
        />
        {causeLabel(a.cause)}
      </span>
      {(a.lsx ?? []).map((l) => (
        <span key={l.id} className="text-k-sm text-[var(--ink-3)]">
          theo{' '}
          <Link
            href={`/mua-hang/yeu-cau/${l.id}`}
            className="num text-[var(--act-text)] underline"
          >
            {l.code}
          </Link>
          {l.orders.length ? ` · ${l.orders.join(', ')}` : ''}
        </span>
      ))}
    </span>
  )
}
