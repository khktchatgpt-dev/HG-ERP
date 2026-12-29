'use client'

import { Replace } from 'lucide-react'
import { useState } from 'react'
import { Combobox } from '@/components/kit'
import { api } from '@/lib/api'
import type { PoMaterial } from '@/lib/po-material.types'
import type { TonKhiMua } from '@/lib/ton-khi-mua'
import { giaLanTruoc, newLine } from '../_lib/po-line'
import { DongTimVatTu } from './ton-vat-tu'
import type { DonCtx } from './useDonChungTu'

/** Mở ô là gõ được ngay. */
const vaoO = (el: HTMLSpanElement | null) => el?.querySelector('input')?.focus()

/**
 * ĐỔI VẬT TƯ của một dòng khi sửa đơn đã duyệt (29/12/2026) — chỉ dòng chưa có phiếu kho.
 * Giữ dòng, SL, Thuộc SP, ghi chú và phần chia lệnh; quy cách, giá lấy theo vật tư mới.
 */
export function DoiVatTu({ d, i, ton }: { d: DonCtx; i: number; ton: TonKhiMua | null }) {
  const [mo, setMo] = useState(false)
  if (!mo)
    return (
      <button
        type="button"
        className="bdh-doi"
        title="Đổi vật tư của dòng này"
        aria-label={`Đổi vật tư dòng ${i + 1}`}
        onClick={() => setMo(true)}
      >
        <Replace size={13} strokeWidth={2} aria-hidden />
      </button>
    )
  return (
    <span
      ref={vaoO}
      className="bdh-doi-o"
      onKeyDown={(e) => e.key === 'Escape' && setMo(false)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMo(false)}
    >
      <Combobox<PoMaterial>
        label={`Vật tư mới của dòng ${i + 1}`}
        placeholder="Gõ mã, tên vật tư mới"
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
            daCo={false}
            gia={giaLanTruoc(d.template, m, d.header.currency)?.so ?? null}
          />
        )}
        onPick={(m) => {
          setMo(false)
          d.setLines((ls) =>
            ls.map((x, k) =>
              k !== i
                ? x
                : {
                    ...newLine(d.template, m, d.header.currency),
                    uid: x.uid,
                    po_line_id: x.po_line_id,
                    qty: x.qty,
                    for_product: x.for_product,
                    qty_demand: x.qty_demand,
                    dm_per_sp: x.dm_per_sp,
                    note: x.note,
                    lsx_split: x.lsx_split,
                  },
            ),
          )
        }}
      />
    </span>
  )
}
