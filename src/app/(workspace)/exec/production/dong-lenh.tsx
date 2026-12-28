import Link from 'next/link'
import { GridRow, Td } from '@/components/kit'
import { oCua, type GdsxDong, type GdsxOGiaCong, type GdsxVuong } from '@/lib/gd-san-xuat'
import type { GdSanXuatBoard } from '@/modules/core/exec/san-xuat.service'
import { CHU_NGAY, ConLai, Mo, ngayGon, PhanTram, so, Vuong } from './chung'

/** MỘT LỆNH trên màn Theo dõi sản xuất: dòng bảng (máy tính) và thẻ (điện thoại). */

function Cd({ d, code }: { d: GdsxDong; code: string }) {
  const o = oCua(d, code)
  if (o.loai === 'khong_qua') return null
  if (o.loai === 'pt') return <PhanTram pt={o.pt} />
  return <Mo title={o.loai === 'chua_so' ? 'Chưa có sổ' : 'Chưa có bảng chi tiết'}>–</Mo>
}

/** Phòng nào giữ việc gì: mỗi phòng một cột, cùng thứ tự với tiêu đề. */
export const PHONG = ['Sản xuất', 'Cung ứng', 'Kỹ thuật'] as const

/** Tên phòng đã ở tiêu đề cột nên câu trong ô rút ngắn. */
function viecCua(d: GdsxDong, phong: GdsxVuong['phong']): string {
  if (phong === 'Cung ứng') return d.don_tre > 0 ? `${d.don_tre} đơn trễ` : ''
  if (phong === 'Kỹ thuật') {
    if (d.co_bang >= d.so_dong && d.co_bang > 0) return ''
    return d.co_bang === 0
      ? 'Thiếu bảng chi tiết'
      : `Thiếu bảng ${d.so_dong - d.co_bang} dòng`
  }
  return d.vuong
    .filter((v) => v.phong === phong)
    .map((v) => v.text)
    .join(', ')
}

function oGiaCongChu(o: GdsxOGiaCong): string {
  return [o.cum > 0 && `${so(o.cum)} cụm`, o.bo > 0 && `${so(o.bo)} bộ`]
    .filter(Boolean)
    .join(', ')
}

export function DongLenh({
  d,
  board,
  onMo,
}: {
  d: GdsxDong
  board: GdSanXuatBoard
  onMo: () => void
}) {
  return (
    <GridRow onClick={onMo}>
      <Td>
        <Link
          href={`/exec/production/${d.id}`}
          className={`${CHU_NGAY} font-semibold text-[var(--act-text)] hover:underline`}
          onClick={(e) => e.stopPropagation()}
        >
          {d.code}
        </Link>
      </Td>
      <Td num>
        <span className={CHU_NGAY}>{d.han ? ngayGon(d.han, board.today) : ''}</span>
      </Td>
      <Td>
        <ConLai con={d.con} />
      </Td>
      {board.cot.map((c, i) => (
        <Td key={c.code} num sep={i === 0}>
          <Cd d={d} code={c.code} />
        </Td>
      ))}
      {board.co_gia_cong && (
        <Td num>
          <span className={CHU_NGAY}>{oGiaCongChu(d.o_gia_cong)}</span>
        </Td>
      )}
      {PHONG.map((p, i) => (
        <Td key={p} sep={i === 0}>
          <span className={CHU_NGAY}>{viecCua(d, p)}</span>
        </Td>
      ))}
    </GridRow>
  )
}

export function TheLenh({ d, board }: { d: GdsxDong; board: GdSanXuatBoard }) {
  return (
    <Link
      href={`/exec/production/${d.id}`}
      className="text-k-body block px-3 py-2.5 active:bg-[var(--act-wash)]"
    >
      <span className="flex items-baseline justify-between gap-2">
        <b className="font-semibold text-[var(--act-text)]">{d.code}</b>
        <span className={`${CHU_NGAY} flex shrink-0 items-baseline gap-2`}>
          {d.han && ngayGon(d.han, board.today)}
          <ConLai con={d.con} />
        </span>
      </span>
      {board.cot.some((c) => oCua(d, c.code).loai === 'pt') && (
        <span className="mt-1.5 grid grid-cols-4 gap-2">
          {board.cot.map((c) => (
            <span key={c.code} className="flex min-w-0 flex-col items-start">
              <span className="text-k-sm text-[var(--ink-3)]">{c.label}</span>
              <Cd d={d} code={c.code} />
            </span>
          ))}
        </span>
      )}
      <span className="mt-1.5 block">
        <Vuong ds={d.vuong} />
      </span>
      {board.co_gia_cong && oGiaCongChu(d.o_gia_cong) && (
        <span className="mt-1 block text-[var(--ink-2)]">
          Ở gia công: {oGiaCongChu(d.o_gia_cong)}
        </span>
      )}
    </Link>
  )
}
