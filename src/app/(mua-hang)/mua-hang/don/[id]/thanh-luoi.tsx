'use client'

import { ChevronDown, ClipboardPaste, PackagePlus, Plus, Search, Split, Trash2 } from 'lucide-react' // prettier-ignore
import { DropdownMenu as M } from 'radix-ui'
import { Combobox } from '@/components/kit'
import { api } from '@/lib/api'
import type { PoMaterial } from '@/lib/po-material.types'
import type { TonKhiMua } from '@/lib/ton-khi-mua'
import { FREE_LINE_TEMPLATES } from '@/lib/po-template'
import { giaLanTruoc } from '@/app/(mua-hang)/mua-hang/don/_lib/po-line'
import { DongTimVatTu } from './ton-vat-tu'
import type { DonCtx } from './useDonChungTu'

/**
 * THANH CÔNG CỤ LƯỚI DÒNG HÀNG lúc soạn (tách khỏi dong-hang.tsx 30/09/2026).
 *
 * Bản trước bày 7 nút cùng một kiểu viền xám, kể cả nút đang khoá ("Xoá dòng"
 * khi chưa chọn, "Thêm còn thiếu" khi lệnh không còn gì) — chủ dự án chấm "rất
 * rối". Nay: ô tìm vật tư là việc chính nên đứng đầu; nút chỉ HIỆN khi dùng được
 * (xoá khi đã chọn dòng, thêm còn thiếu khi lệnh còn mã, chia đợt khi chưa chia);
 * thao tác ít dùng gom vào menu "Thêm". 27/12/2026: bỏ kit cho nút và menu, "Dán từ Excel"
 * ra ngoài thanh vì đơn dài đều nhập bằng đường đó.
 */
export function ThanhLuoi({ d, ton }: { d: DonCtx; ton: TonKhiMua | null }) {
  const { sel, addMaterial, addFree, removeSel, setPaste, setQuickAdd, usedIds } = d
  const { drafting, pending, addFromNeeds, goTo, shipCols, dotMo, setDotMo } = d
  // Đơn mới chưa chọn mẫu (12/10/2026): CHỖ thêm dòng nói lý do, bấm là tới ô Mẫu đơn —
  // mọi đường thêm dòng đều chặn ở `chuaChonMau` cho tới khi chọn.
  if (!d.mauDaChon)
    return (
      <button type="button" className="bdh-nut" onClick={() => d.toiO('Mẫu đơn')}>
        Chọn mẫu đơn để thêm dòng
        {d.p.seedCodes
          ? ` · ${d.p.seedCodes.codes.length} vật tư đang chờ đổ vào lưới`
          : ''}
      </button>
    )
  const viec = [
    // Dòng HÀNG không mã chỉ mẫu gỗ (đặt theo mã SP) — mẫu khác service chặn khi lưu.
    ...(FREE_LINE_TEMPLATES.includes(d.template)
      ? [{ label: 'Dòng tự do (mã SP, không gắn vật tư)', onClick: () => addFree() }]
      : []),
    // Sửa đơn đã duyệt: bảng nhường chỗ cho khung thay đổi nên hai việc này vào menu.
    ...(d.adjusting
      ? [
          { label: 'Phí / dịch vụ', onClick: () => addFree(true) },
          { label: 'Dán từ Excel', onClick: () => setPaste(true) },
        ]
      : []),
    { label: 'Khai vật tư mới vào danh mục', onClick: () => setQuickAdd(true) },
  ]
  return (
    <>
      <div className="bdh-tim">
        <Search size={16} strokeWidth={1.8} aria-hidden />
        <Combobox<PoMaterial>
          label="Thêm vật tư"
          placeholder="Thêm vật tư: gõ mã, tên hoặc quy cách"
          search={async (q) =>
            (
              await api<{ materials: PoMaterial[] }>(
                `/api/dept/supply/po-materials?q=${encodeURIComponent(q)}&limit=12`,
              )
            ).materials
          }
          keyOf={(m) => m.id}
          listMin={720}
          render={(m) => (
            <DongTimVatTu
              m={m}
              ton={ton}
              daCo={usedIds.has(m.id)}
              gia={giaLanTruoc(d.template, m, d.header.currency)?.so ?? null}
            />
          )}
          onPick={addMaterial}
        />
      </div>
      {sel.length > 0 && (
        <button type="button" className="bdh-nut xoa" onClick={removeSel}>
          <Trash2 size={15} strokeWidth={1.8} aria-hidden />
          {d.adjusting ? `Bỏ ${sel.length} dòng` : `Xoá ${sel.length} dòng đã chọn`}
        </button>
      )}
      {drafting && pending.length > 0 && (
        <button
          type="button"
          className="bdh-nut"
          title="Thêm mọi mã lệnh còn thiếu vào đơn"
          onClick={() => void addFromNeeds(pending)}
        >
          <PackagePlus size={15} strokeWidth={1.8} aria-hidden />
          Thêm {pending.length} mã lệnh còn thiếu
        </button>
      )}
      {drafting && shipCols.length === 0 && !dotMo && (
        <button
          type="button"
          className="bdh-nut"
          title="Chia SL từng dòng theo nhiều ngày giao — đơn giao một lần thì bỏ qua"
          onClick={() => {
            setDotMo(true)
            requestAnimationFrame(() => goTo('dot-giao'))
          }}
        >
          <Split size={15} strokeWidth={1.8} aria-hidden />
          Chia đợt giao
        </button>
      )}
      {!d.adjusting && (
        <>
          {/* PHÍ / DỊCH VỤ (0234) — công dán, phí in bản, phí giao hàng NCC thu chung
            hoá đơn… Không khai vật tư cho từng khoản phí; mọi mẫu dùng được. */}
          <button
            type="button"
            className="bdh-nut"
            title="Khoản phí / dịch vụ NCC tính trên đơn này (công dán, phí in bản, phí giao hàng…) — gõ tên, không cần mã vật tư, không nhập kho"
            onClick={() => addFree(true)}
          >
            <Plus size={15} strokeWidth={1.8} aria-hidden />
            Phí / dịch vụ
          </button>
          <button type="button" className="bdh-nut" onClick={() => setPaste(true)}>
            <ClipboardPaste size={15} strokeWidth={1.8} aria-hidden />
            Dán từ Excel
          </button>
        </>
      )}
      <M.Root>
        <M.Trigger className="bdh-nut" aria-label="Thêm cách nhập dòng">
          Thêm
          <ChevronDown size={15} strokeWidth={1.8} aria-hidden />
        </M.Trigger>
        <M.Portal>
          <div className="kit contents">
            <M.Content
              align="end"
              sideOffset={6}
              collisionPadding={12}
              className="z-[var(--z-pop)] min-w-[240px] rounded-[8px] border border-[var(--line)] bg-[var(--surface-card)] p-1 text-[13px] text-[var(--ink)] shadow-[0_10px_28px_rgba(15,20,28,.16)]"
            >
              {viec.map((v) => (
                <M.Item
                  key={v.label}
                  onSelect={v.onClick}
                  className="cursor-pointer rounded-[5px] px-2.5 py-2 outline-none data-[highlighted]:bg-[var(--act-wash)]"
                >
                  {v.label}
                </M.Item>
              ))}
            </M.Content>
          </div>
        </M.Portal>
      </M.Root>
    </>
  )
}
