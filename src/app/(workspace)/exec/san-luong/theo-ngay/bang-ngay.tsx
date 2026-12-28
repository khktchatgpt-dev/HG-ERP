import Link from 'next/link'
import { Grid, GridBody, GridHead, GridRow, Td, Th } from '@/components/kit'
import { congO, type TnMa, type TnO } from '@/lib/gd-theo-ngay'
import { cn } from '@/lib/utils'
import type { TheoNgay } from '@/modules/core/exec/theo-ngay.service'
import { CHU_NGAY, duongMa, NutMo, so } from '../../production/chung'

/** Lệnh → mã → cụm, chi tiết; mỗi công đoạn hai cột: sản phẩm và số đã ghi. */

type Props = { d: TheoNgay; mo: ReadonlySet<string>; onBat: (khoa: string) => void }

const Sp = ({ o }: { o: TnO | undefined }) =>
  o?.sp == null ? null : (
    <span className={cn(CHU_NGAY, o.sp === 0 && 'text-[var(--ink-3)]')}>{so(o.sp)}</span>
  )

const Ghi = ({ o }: { o: TnO | undefined }) =>
  o ? (
    <span className={CHU_NGAY}>
      {o.ghi.map((g) => (
        <span key={g.don_vi} className="block whitespace-nowrap">
          {so(g.qty)} <span className="text-[var(--ink-3)]">{g.don_vi}</span>
        </span>
      ))}
    </span>
  ) : null

/** Một mã đang lọc thì mở sẵn cụm của nó. */
const dangMo = ({ d, mo }: Pick<Props, 'd' | 'mo'>, m: TnMa) =>
  mo.has(m.khoa) !== (d.ma !== '')

export function BangNgay({ d, mo, onBat }: Props) {
  const o = (os: Record<string, TnO>, dam = false) =>
    d.cot.flatMap((c) => [
      <Td key={`${c.code}-sp`} num sep>
        <span className={cn(dam && 'font-semibold')}>
          <Sp o={os[c.code]} />
        </span>
      </Td>,
      <Td key={`${c.code}-ghi`} num>
        <span className={cn(dam && 'font-semibold')}>
          <Ghi o={os[c.code]} />
        </span>
      </Td>,
    ])
  const dam = (t: string) => <b className={cn(CHU_NGAY, 'font-semibold')}>{t}</b>
  return (
    <Grid minWidth={400 + d.cot.length * 180} size="md">
      <GridHead
        groups={
          <>
            <Th rows={2}>Lệnh, sản phẩm, cụm</Th>
            <Th rows={2} num width={86}>
              Đặt
            </Th>
            {d.cot.map((c) => (
              <Th key={c.code} group sep span={2}>
                {c.label}
              </Th>
            ))}
          </>
        }
      >
        {d.cot.flatMap((c) => [
          <Th key={`${c.code}-sp`} num sep width={70}>
            Đủ bộ
          </Th>,
          <Th key={`${c.code}-ghi`} num width={110}>
            Đã ghi
          </Th>,
        ])}
      </GridHead>
      {d.dong.length > 1 && (
        <GridBody>
          <GridRow>
            <Td colSpan={2}>{dam(`Cả xưởng, ${d.dong.length} lệnh`)}</Td>
            {o(congO(d.dong), true)}
          </GridRow>
        </GridBody>
      )}
      {d.dong.map((l) => (
        <GridBody key={l.id}>
          <GridRow>
            <Td colSpan={2}>
              <Link
                href={`/exec/production/${l.id}`}
                className={cn(
                  CHU_NGAY,
                  'font-semibold text-[var(--act-text)] hover:underline',
                )}
              >
                {l.code}
              </Link>
            </Td>
            {o(l.o, true)}
          </GridRow>
          {l.ma.flatMap((m) => {
            const on = dangMo({ d, mo }, m)
            return [
              <GridRow key={m.khoa}>
                <Td>
                  <span className="flex items-center gap-1 pl-3">
                    <NutMo mo={on} ten={m.ma} onBat={() => onBat(m.khoa)} />
                    <span className={cn(CHU_NGAY, 'min-w-0 whitespace-normal')}>
                      <Link
                        href={duongMa(l.id, m.ma)}
                        className="text-[var(--act-text)] hover:underline"
                      >
                        {m.ma}
                      </Link>{' '}
                      <span className="text-[var(--ink-2)]">{m.ten}</span>
                    </span>
                  </span>
                </Td>
                <Td num>
                  <span className={CHU_NGAY}>
                    {so(m.sl)} {m.don_vi}
                  </span>
                </Td>
                {o(m.o)}
              </GridRow>,
              ...(on
                ? m.cum.map((c) => (
                    <GridRow key={`${m.khoa}|${c.ten}`}>
                      <Td colSpan={2}>
                        <span
                          className={cn(
                            CHU_NGAY,
                            'block pl-11 whitespace-normal text-[var(--ink-2)]',
                          )}
                        >
                          {c.ten}
                        </span>
                      </Td>
                      {o(c.o)}
                    </GridRow>
                  ))
                : []),
            ]
          })}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheNgay({ d, mo, onBat }: Props) {
  const bang = (os: Record<string, TnO>, coSp = true) => (
    <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1">
      {d.cot
        .filter((c) => os[c.code])
        .map((c) => (
          <div key={c.code} className="flex items-start justify-between gap-2">
            <dt className="text-[var(--ink-3)]">{c.label}</dt>
            <dd className="text-right">
              {coSp && os[c.code].sp != null && (
                <b className="block font-semibold tabular-nums">
                  {`đủ ${so(os[c.code].sp!)} bộ`}
                </b>
              )}
              <Ghi o={os[c.code]} />
            </dd>
          </div>
        ))}
    </dl>
  )
  return (
    <div className="flex flex-col gap-4">
      {d.dong.length > 1 && (
        <section className="text-k-body border border-[var(--line)] bg-[var(--surface-card)] px-3 py-2.5">
          <h2 className="font-semibold">Cả xưởng, {d.dong.length} lệnh</h2>
          {bang(congO(d.dong))}
        </section>
      )}
      {d.dong.map((l) => (
        <section
          key={l.id}
          className="text-k-body divide-y divide-[var(--hair)] border border-[var(--line)] bg-[var(--surface-card)]"
        >
          <div className="px-3 py-2.5">
            <h2>
              <Link
                href={`/exec/production/${l.id}`}
                className="font-semibold text-[var(--act-text)] hover:underline"
              >
                {l.code}
              </Link>
            </h2>
            {l.ma.length > 1 && bang(l.o)}
          </div>
          {l.ma.map((m) => {
            const on = dangMo({ d, mo }, m)
            return (
              <div key={m.khoa} className="px-3 py-2.5">
                <div className="flex items-start gap-1">
                  <NutMo mo={on} ten={m.ma} onBat={() => onBat(m.khoa)} />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={duongMa(l.id, m.ma)}
                      className="break-words text-[var(--act-text)] hover:underline"
                    >
                      {m.ma}
                    </Link>
                    <div className="text-[var(--ink-2)]">{m.ten}</div>
                  </div>
                  <span className="shrink-0 text-[var(--ink-2)]">
                    đặt {so(m.sl)} {m.don_vi}
                  </span>
                </div>
                {bang(m.o)}
                {on &&
                  m.cum.map((c) => (
                    <div
                      key={c.ten}
                      className="mt-2 border-t border-[var(--hair)] pt-2 pl-7"
                    >
                      {c.ten}
                      {bang(c.o, false)}
                    </div>
                  ))}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
