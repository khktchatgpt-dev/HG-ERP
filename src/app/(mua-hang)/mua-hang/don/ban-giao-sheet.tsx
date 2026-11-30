'use client'

import { Consequence, Sheet, SheetActions } from '@/components/kit'
import { PO_STATUS_LABEL, type PoStatus } from '@/lib/po-status'
import type { ChonCtx } from './chon-nhieu'

/**
 * HỘP BÀN GIAO NHIỀU ĐƠN — khung 3 bản vẽ `5VRuDBQEeHpNJYefViZZXc` (Q6, 30/11/2026).
 *
 * Ca chính: một người nghỉ việc / nghỉ phép, trưởng phòng lọc "Người phụ trách =
 * người đó", tích tất cả, chọn người nhận. Bày SỐ ĐƠN mỗi người đang giữ để chia
 * cho người còn rảnh, và nói rõ người nhận chỉ nhận MỘT chuông.
 */
export function BanGiaoSheet({ d }: { d: ChonCtx }) {
  const s = d.sheet!
  const ids = s.run.map((r) => r.id)
  const n = ids.length

  // Ai đang giữ những đơn này (thường một người) + đơn ở bước nào.
  const tu = new Map<string, number>()
  const buoc = new Map<string, number>()
  for (const id of ids) {
    const t = d.tenNguoi(d.ownerOf(id))
    tu.set(t, (tu.get(t) ?? 0) + 1)
    const st = d.po(id)?.status as PoStatus | undefined
    const b = st ? (PO_STATUS_LABEL[st] ?? st) : '?'
    buoc.set(b, (buoc.get(b) ?? 0) + 1)
  }
  // Người đang giữ CẢ tập đơn này thì không phải người nhận. Thứ tự như bản vẽ: nhiều đơn trên.
  const nhan = d.nhan
    .filter((u) => !ids.every((id) => d.ownerOf(id) === u.id))
    .sort((a, b) => (d.giu.get(b.id) ?? 0) - (d.giu.get(a.id) ?? 0))
  const chon = d.nhan.find((u) => u.id === d.nguoi)
  const da = chon ? ids.filter((id) => d.ownerOf(id) === chon.id).length : 0

  return (
    <Sheet
      open
      onClose={() => !d.busy && d.setSheet(null)}
      title={`Bàn giao ${n} đơn`}
      subtitle={`Đang phụ trách: ${[...tu].map(([t, k]) => (tu.size > 1 ? `${t} ${k}` : t)).join(' · ')}`} // prettier-ignore
      stakes="vua"
      width={440}
      footer={
        <SheetActions
          busy={d.busy}
          onCancel={() => d.setSheet(null)}
          onConfirm={() => void d.chay()}
          cancelLabel="Thôi"
          confirmLabel={
            chon ? `Bàn giao ${n - da} đơn cho ${chon.name}` : 'Chọn người nhận'
          }
          disabled={!chon || n - da === 0}
        />
      }
    >
      <p className="text-k-sm mb-3 text-[var(--ink-3)]">
        {[...buoc].map(([b, k]) => `${b} ${k}`).join(' · ')}
        {s.skip.length > 0 && ` · bỏ qua ${s.skip.length} đơn không bàn giao được`}
      </p>
      <fieldset className="mb-3">
        <legend className="text-k-label mb-1 block font-bold tracking-[.07em] text-[var(--ink-3)] uppercase">
          Người nhận
        </legend>
        {nhan.length === 0 && (
          <p className="text-k-sm text-[var(--warn)]">
            Chưa có ai khác có quyền làm đơn mua — nhờ quản trị cấp quyền Cung ứng trước.
          </p>
        )}
        {nhan.map((u) => (
          <label
            key={u.id}
            className={[
              'text-k-sm flex cursor-pointer items-center gap-2 border-b border-[var(--line-faint)] px-1 py-1.5',
              d.nguoi === u.id
                ? 'bg-[var(--act-wash)]'
                : 'hover:bg-[var(--surface-hover)]',
            ].join(' ')}
          >
            <input
              type="radio"
              name="nguoi-nhan"
              checked={d.nguoi === u.id}
              onChange={() => d.setNguoi(u.id)}
            />
            <span className="flex-1">{u.name}</span>
            <span className="num text-[var(--ink-3)]">
              đang giữ {d.giu.get(u.id) ?? 0}
            </span>
          </label>
        ))}
      </fieldset>
      {da > 0 && (
        <p className="text-k-sm mb-3 font-semibold text-[var(--warn)]">
          {da} đơn đã do {chon!.name} phụ trách — bỏ qua.
        </p>
      )}
      <Consequence>
        {chon
          ? `${chon.name} thành người phụ trách ${n - da} đơn: sửa nháp, gửi duyệt, theo dõi giao hàng. ${chon.name} nhận MỘT thông báo gộp, không phải ${n - da} thông báo. Lịch sử từng đơn ghi việc bàn giao.`
          : 'Chọn người nhận. Người đó nhận MỘT thông báo gộp; lịch sử từng đơn ghi việc bàn giao.'}
      </Consequence>
    </Sheet>
  )
}
