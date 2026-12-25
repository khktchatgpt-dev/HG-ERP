'use client'

import { useEffect, useRef, useState } from 'react'
import { columnsFor } from '@/app/print/supply/cot-phieu-in'
import type { PoPrintLine } from '@/app/print/supply/PoPrintSheet'
import { nhanGoc, type FormCol } from '@/lib/po-form'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { laCotTuTao, poPriceUnitPerLine } from '@/lib/po-fields'

/** Dòng ví dụ điền đủ mọi ô — cột nào trong mẫu cũng có chữ để xem. */
const VI_DU: PoPrintLine = {
  id: 'vd',
  material_code: 'VT-0001',
  product_code: 'SP-0001',
  material_name: 'Tên hàng ví dụ',
  material_unit: 'Cái',
  qty_ordered: 100,
  unit_price: 12000,
  price_basis: 'unit',
  qty2: 250,
  unit2_per_unit: 2.5,
  unit2: 'kg',
  spec: '50×50×1,2',
  note: 'Giao đợt 1',
  material_grade: 'Loại A',
  dm_per_sp: 2,
  qty_demand: 90,
  qty_on_hand: 0,
  die_code: 'K-01',
  weight_per_m: 0.5,
  bar_length_m: 5,
  dimension_text: '1000×800',
  finish: 'Trắng',
  weight_per_unit: 2.5,
  m3_per_unit: 0.02,
  warranty_text: '12 tháng',
  print_spec: 'In 1 màu',
  open_style: 'Nắp gài',
  pcs_per_ctn: 4,
  inner_l_mm: 600,
  inner_w_mm: 400,
  inner_h_mm: 300,
  area_m2: 1.2,
  price_per_m2: 9000,
  print_fee: 500,
  carton_basis: null,
}

/**
 * BẢNG HÀNG CỦA PHIẾU — vừa xem vừa sửa. Cột dựng bằng đúng `columnsFor` của phiếu in;
 * bấm tiêu đề là chọn cột, kéo tiêu đề là đổi chỗ (điện thoại dùng nút ở khối dưới).
 */
export function XemPhieu({
  template,
  cols,
  chon,
  suaDuoc,
  onChon,
  onKeo,
}: {
  template: PoTemplate
  cols: FormCol[]
  chon: string
  suaDuoc: boolean
  onChon: (key: string) => void
  /** Thả cột `key` vào chỗ của cột `dich`. */
  onKeo: (key: string, dich: string) => void
}) {
  const [keo, setKeo] = useState<string | null>(null)
  const [tren, setTren] = useState<string | null>(null)
  // Màn hẹp: cột vừa chọn / vừa thêm có thể nằm khuất — cuộn bảng tới nó.
  const khung = useRef<HTMLDivElement>(null)
  const oChon = useRef<HTMLTableCellElement>(null)
  const cho = cols.findIndex((c) => c.key === chon)
  useEffect(() => {
    const k = khung.current
    const o = oChon.current
    if (!k || !o) return
    if (o.offsetLeft < k.scrollLeft) k.scrollLeft = o.offsetLeft
    else if (o.offsetLeft + o.offsetWidth > k.scrollLeft + k.clientWidth)
      k.scrollLeft = o.offsetLeft + o.offsetWidth - k.clientWidth
  }, [chon, cho])
  const extra = Object.fromEntries(
    cols.filter((c) => laCotTuTao(c.key)).map((c) => [c.key, c.kind === 'number' ? 12.5 : 'ví dụ']), // prettier-ignore
  )
  const l = { ...VI_DU, extra }
  const bang = columnsFor(template, 'VND', {
    lines: [l],
    cot: cols,
    goc: null,
    orderDate: new Date(2026, 0, 15),
    expectedAt: '2026-01-30',
    priceUnitOf: poPriceUnitPerLine(poTemplateMeta(template).priceUnit, [l]),
  })
  const viTri = (k: string | null) => cols.findIndex((c) => c.key === k)
  /**
   * Kéo bằng con trỏ chuột, tự theo dõi: kéo-thả sẵn của trình duyệt không nhận khi nắm
   * vào nút. Dưới 6px coi là bấm chọn. Cảm ứng để nguyên cho vuốt ngang bảng.
   */
  const batKeo = (e: React.PointerEvent, key: string) => {
    if (!suaDuoc || e.pointerType === 'touch' || e.button !== 0) return
    const x0 = e.clientX
    let dang = false
    let dich: string | null = null
    const di = (m: PointerEvent) => {
      if (!dang && Math.abs(m.clientX - x0) < 6) return
      dang = true
      setKeo(key)
      const th = [...(khung.current?.querySelectorAll<HTMLElement>('th') ?? [])].find(
        (t) => {
          const r = t.getBoundingClientRect()
          return m.clientX >= r.left && m.clientX < r.right
        },
      )
      dich = th?.dataset.cot ?? null
      setTren(dich)
    }
    const het = (m: PointerEvent) => {
      window.removeEventListener('pointermove', di)
      window.removeEventListener('pointerup', het)
      window.removeEventListener('pointercancel', het)
      setKeo(null)
      setTren(null)
      if (m.type !== 'pointerup' || !dang || !dich || dich === key) return
      onChon(key)
      onKeo(key, dich)
    }
    window.addEventListener('pointermove', di)
    window.addEventListener('pointerup', het)
    window.addEventListener('pointercancel', het)
  }
  /** Vạch xanh báo chỗ cột sẽ rơi: bên trái khi kéo về trước, bên phải khi kéo ra sau. */
  const vach = (k: string) =>
    !keo || tren !== k || keo === k
      ? ''
      : viTri(keo) > viTri(k)
        ? 'shadow-[inset_4px_0_0_var(--act)]'
        : 'shadow-[inset_-4px_0_0_var(--act)]'
  const nen = (k: string) =>
    suaDuoc && k === chon ? 'bg-[var(--act-wash)]!' : 'bg-white!'
  return (
    <div ref={khung} className="relative overflow-x-auto">
      <table className="w-full border-collapse bg-white text-[13px] text-black">
        <thead>
          <tr>
            {cols.map(({ key }) => {
              const nhan =
                bang.find((b) => b.key === key)?.label ?? nhanGoc(template, key)
              return (
                <th
                  key={key}
                  ref={key === chon ? oChon : undefined}
                  data-cot={key}
                  onPointerDown={(e) => batKeo(e, key)}
                  className={`border! border-black! p-0! text-center! align-middle! text-[12.5px]! tracking-normal! whitespace-normal! text-black! normal-case! ${nen(key)} ${vach(key)} ${keo === key ? 'opacity-50' : ''}`}
                >
                  {suaDuoc ? (
                    // Không dùng <button>: Firefox không cho kéo ô cha khi nắm vào nút.
                    <div
                      role="button"
                      tabIndex={0}
                      aria-pressed={key === chon}
                      onClick={() => onChon(key)}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter' && e.key !== ' ') return
                        e.preventDefault()
                        onChon(key)
                      }}
                      className={`flex min-h-[44px] w-full cursor-grab items-center justify-center px-2 py-1.5 font-bold select-none hover:bg-[var(--act-wash)] active:cursor-grabbing ${key === chon ? 'text-[var(--act-text)] underline decoration-2 underline-offset-4' : ''}`}
                    >
                      {nhan}
                    </div>
                  ) : (
                    <span className="block px-2 py-1.5">{nhan}</span>
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          <tr>
            {cols.map(({ key }) => {
              const c = bang.find((b) => b.key === key)
              return (
                <td
                  key={key}
                  onClick={() => suaDuoc && onChon(key)}
                  className={`border! border-black! px-2! py-2! whitespace-normal! ${nen(key)} ${c?.align === 'right' ? 'text-right!' : c?.align === 'left' ? 'text-left!' : 'text-center!'}`}
                >
                  {c?.cell(l, 0)}
                </td>
              )
            })}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
