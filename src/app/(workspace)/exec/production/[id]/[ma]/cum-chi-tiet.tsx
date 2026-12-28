import { Grid, GridBody, GridHead, GridRow, Td, Th } from '@/components/kit'
import type { CtmHang } from '@/lib/gd-chi-tiet-ma'
import { cn } from '@/lib/utils'
import type { ChiTietMa } from '@/modules/core/exec/chi-tiet-ma.service'
import { CHU_NGAY, Mo, so, Soat } from '../../chung'
import type { Loc } from './ChiTietMaScreen'

/** Tab CỤM VÀ CHI TIẾT: cụm một dòng đậm, chi tiết của cụm thụt vào bên dưới. */

type Props = { d: ChiTietMa; onXem: (l: Loc) => void }

function NutSo({
  h,
  cd,
  ten,
  onXem,
}: {
  h: CtmHang
  cd: string
  ten: string
  onXem: Props['onXem']
}) {
  // prettier-ignore
  const o = h.cd[cd]
  if (!o) return null
  if (o.done === 0) return <Mo title="Chưa có sổ">–</Mo>
  return (
    <button
      type="button"
      onClick={() => onXem({ khoa: h.khoa, cd })}
      aria-label={`${h.ten}, ${ten}: ${so(o.done)}. Xem các lần ghi`}
      className={cn(
        CHU_NGAY,
        'cursor-pointer underline decoration-[var(--line)] underline-offset-4 hover:decoration-current',
        o.done > o.needed
          ? 'text-[var(--warn)]'
          : o.done >= o.needed && 'text-[var(--done)]',
      )}
    >
      {so(o.done)}
    </button>
  )
}

function KetLuan({ h }: { h: CtmHang }) {
  return (
    <div className={CHU_NGAY}>
      {h.thieu ?? <span className="text-[var(--done)]">Đủ</span>}
      {h.soat.map((t) => (
        <div key={t}>
          <Soat>{t}</Soat>
        </div>
      ))}
    </div>
  )
}

export function BangCum({ d, onXem }: Props) {
  const dong = (h: CtmHang, con: boolean) => (
    <GridRow key={h.khoa}>
      <Td>
        <span
          className={cn(
            CHU_NGAY,
            'block whitespace-normal',
            con ? 'pl-5' : 'font-semibold',
          )}
        >
          {h.ten}
        </span>
      </Td>
      <Td>
        <span className={cn(CHU_NGAY, 'text-[var(--ink-2)]')}>{h.quy_cach}</span>
      </Td>
      <Td num>
        <span className={CHU_NGAY}>{so(h.moi_bo)}</span>
      </Td>
      <Td num>
        <span className={CHU_NGAY}>{so(h.can)}</span>
      </Td>
      {d.cot.map((c, i) => (
        <Td key={c.code} num sep={i === 0}>
          <NutSo h={h} cd={c.code} ten={c.label} onXem={onXem} />
        </Td>
      ))}
      <Td sep>
        <KetLuan h={h} />
      </Td>
    </GridRow>
  )
  return (
    <Grid minWidth={680 + d.cot.length * 84} size="md">
      <GridHead>
        <Th>Cụm, chi tiết</Th>
        <Th width={170}>Quy cách (mm)</Th>
        <Th num width={64}>
          Mỗi bộ
        </Th>
        <Th num width={76}>
          Cần
        </Th>
        {d.cot.map((c, i) => (
          <Th key={c.code} num sep={i === 0} width={84}>
            {c.label}
          </Th>
        ))}
        <Th sep width={170}>
          Còn thiếu
        </Th>
      </GridHead>
      {d.nhom.map((n) => (
        <GridBody key={n.cum?.khoa ?? n.ten}>
          {n.cum ? (
            dong(n.cum, false)
          ) : (
            <GridRow>
              <Td colSpan={5 + d.cot.length}>
                <span className={cn(CHU_NGAY, 'font-semibold')}>{n.ten}</span>
              </Td>
            </GridRow>
          )}
          {n.ct.map((h) => dong(h, true))}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheCum({ d, onXem }: Props) {
  const khoi = (h: CtmHang, con: boolean) => (
    <div key={h.khoa} className={cn('py-2.5', con && 'border-t border-[var(--line)]')}>
      <div className="flex items-baseline justify-between gap-3">
        <span
          className={cn('min-w-0 break-words', con ? 'text-k-body' : 'text-k-lg font-semibold')} // prettier-ignore
        >
          {h.ten}
        </span>
        <span className="text-k-sm shrink-0 text-[var(--ink-2)] tabular-nums">
          cần {so(h.can)}
        </span>
      </div>
      {h.quy_cach && (
        <div className="text-k-sm text-[var(--ink-3)]">
          {h.quy_cach}, mỗi bộ {so(h.moi_bo)}
        </div>
      )}
      <div className="text-k-body mt-1 flex flex-wrap gap-x-5 gap-y-1">
        {d.cot
          .filter((c) => h.cd[c.code])
          .map((c) => (
            <span key={c.code}>
              <span className="text-[var(--ink-3)]">{c.label} </span>
              <NutSo h={h} cd={c.code} ten={c.label} onXem={onXem} />
            </span>
          ))}
      </div>
      <div className="text-k-body mt-0.5">
        <KetLuan h={h} />
      </div>
    </div>
  )
  return (
    <ul className="flex flex-col gap-2">
      {d.nhom.map((n) => (
        <li
          key={n.cum?.khoa ?? n.ten}
          className="border border-[var(--line)] bg-[var(--surface-card)] px-3"
        >
          {n.cum ? (
            khoi(n.cum, false)
          ) : (
            <h2 className="text-k-lg py-2.5 font-semibold">{n.ten}</h2>
          )}
          {n.ct.map((h) => khoi(h, true))}
        </li>
      ))}
    </ul>
  )
}
