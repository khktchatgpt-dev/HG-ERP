import { columnsFor } from '@/app/print/supply/cot-phieu-in'
import type { PoPrintLine } from '@/app/print/supply/PoPrintSheet'
import type { FormCol } from '@/lib/po-form'
import { poTemplateMeta, type PoTemplate } from '@/lib/po-template'
import { poPriceUnitPerLine } from '@/lib/po-fields'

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

/** XEM TRƯỚC BẢNG HÀNG — cột dựng bằng đúng `columnsFor` của phiếu in. */
export function XemPhieu({ template, cols }: { template: PoTemplate; cols: FormCol[] }) {
  const lines = [VI_DU]
  const bang = columnsFor(template, 'VND', {
    lines,
    cot: cols,
    goc: null,
    orderDate: new Date(2026, 0, 15),
    expectedAt: '2026-01-30',
    priceUnitOf: poPriceUnitPerLine(poTemplateMeta(template).priceUnit, lines),
  })
  return (
    <div className="min-w-0 px-4 py-3 lg:overflow-auto">
      <div className="pb-2 text-[12px] font-semibold text-[var(--ink-2)]">
        Bảng hàng trên phiếu in
      </div>
      <div className="overflow-x-auto pb-2">
        <table className="w-full border-collapse bg-white text-[12px] text-black">
          <thead>
            <tr>
              {bang.map((c) => (
                <th
                  key={c.key}
                  className="border! border-black! bg-white! px-1.5! py-1! text-center! align-middle! text-[11.5px]! tracking-normal! whitespace-normal! text-black! normal-case!"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id}>
                {bang.map((c) => (
                  <td
                    key={c.key}
                    className={`border! border-black! px-1.5! py-1! whitespace-normal! ${c.align === 'right' ? 'text-right!' : c.align === 'left' ? 'text-left!' : 'text-center!'}`}
                  >
                    {c.cell(l, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="max-w-[560px] text-[12.5px] text-[var(--ink-2)]">
        Số liệu trên là ví dụ. Cột mà cả đơn không dòng nào có dữ liệu sẽ không in. Đơn
        USD có tỷ giá sẽ tự có thêm cột đơn giá VND.
      </p>
    </div>
  )
}
