import Link from 'next/link'
import { Grid, GridBody, GridHead, GridRow, GroupRow, Td, Th } from '@/components/kit'
import { congTuan, tongDonVi, type SlNoi, type SlTuan } from '@/lib/gd-san-luong'
import { cn } from '@/lib/utils'
import type { SanLuongNgay } from '@/modules/core/exec/san-luong.service'
import {
  CHU_NGAY,
  duongMa,
  duongTheoNgay,
  Mo,
  ngayGon,
  NutMo,
  so,
} from '../production/chung'

const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

/** Bảng một tuần: nơi làm → mã → cụm. Máy tính là bảng, điện thoại là thẻ. */

type Props = {
  d: SanLuongNgay
  noi: SlNoi[]
  /** Tổ của công đoạn này không có số trong hai tuần. */
  nghi: SanLuongNgay['to_cuoi']
  /** Khoá các mã đang mở xem từng cụm. */
  mo: ReadonlySet<string>
  onBat: (khoa: string) => void
}

const NHOM = [
  { nguon: 'to', ten: 'Sổ của tổ' },
  { nguon: 'gc', ten: 'Gia công, đội khoán' },
] as const

function Ngay({ n, sau }: { n: number | null; sau: boolean }) {
  if (n != null) return <span className={CHU_NGAY}>{so(n)}</span>
  return sau ? null : <Mo title="Không có số ghi">–</Mo>
}

const cuoiCua = (d: SanLuongNgay, n: SlNoi) =>
  n.nguon === 'to' ? d.to_cuoi.find((t) => t.ten === n.noi)?.cuoi : null

const cauNghi = (d: SanLuongNgay, ds: Props['nghi']) =>
  `Không có số trong hai tuần này: ${ds
    .map((t) => `${t.ten} (${t.cuoi ? `lần cuối ${ngayGon(t.cuoi, d.today)}` : 'chưa ghi lần nào'})`)
    .join(', ')}.` // prettier-ignore

/** Cuối bảng: tuần trước và chênh lệch theo từng ngày, chỉ tính những ngày sổ đã ghi tới. */
function soVoiTruoc(d: SanLuongNgay, noi: SlNoi[]) {
  const toi = d.ngay.findLastIndex((n) => d.ghi_cuoi != null && n <= d.ghi_cuoi)
  return tongDonVi(noi).map((t) => {
    const ds = noi.filter((n) => n.don_vi === t.don_vi)
    const nay = congTuan(ds)
    const truoc = congTuan(ds.map((n) => ({ ngay: n.truoc_ngay })))
    const lech = nay.map((n, i) =>
      i > toi || (n == null && truoc[i] == null) ? null : (n ?? 0) - (truoc[i] ?? 0),
    )
    return {
      don_vi: t.don_vi,
      truoc,
      truoc_tong: t.truoc,
      lech,
      lech_tong: lech.reduce<number>((a, n) => a + (n ?? 0), 0),
      ky:
        toi < 0 ? null : toi === 6 ? 'cả tuần' : toi === 0 ? 'T2' : `T2 đến ${THU[toi]}`,
    }
  })
}

const Lech = ({ n }: { n: number | null }) =>
  n == null ? null : (
    <span
      className={cn(
        CHU_NGAY,
        n < 0 ? 'text-[var(--warn)]' : n > 0 && 'text-[var(--done)]',
      )}
    >
      {n > 0 ? `+${so(n)}` : n < 0 ? `−${so(-n)}` : '0'}
    </span>
  )

export function BangTuan({ d, noi, nghi, mo, onBat }: Props) {
  const o7 = (t: SlTuan) =>
    t.map((n, i) => (
      <Td key={THU[i]} num sep={i === 0}>
        <Ngay n={n} sau={d.ngay[i] > d.today} />
      </Td>
    ))
  const chu = (s: string, lop: string) => (
    <span className={cn(CHU_NGAY, 'block whitespace-normal', lop)}>{s}</span>
  )
  return (
    <Grid minWidth={1020} size="md">
      <GridHead>
        <Th>Nơi làm, mã, cụm</Th>
        <Th width={150}>Lệnh</Th>
        {d.ngay.map((n, i) => (
          <Th key={n} num sep={i === 0} width={66}>
            {n > d.today ? (
              `${THU[i]} ${n.slice(8)}`
            ) : (
              <Link
                href={duongTheoNgay({ tu: n, den: n })}
                aria-label={`Xem riêng ngày ${ngayGon(n, d.today)}`}
                className="text-[var(--act-text)] hover:underline"
              >
                {THU[i]} {n.slice(8)}
              </Link>
            )}
          </Th>
        ))}
        <Th num sep width={84}>
          Cả tuần
        </Th>
        <Th num width={84}>
          Tuần trước
        </Th>
        <Th num width={74}>
          Sổ cuối
        </Th>
      </GridHead>
      {NHOM.map((nh) => {
        const ds = noi.filter((n) => n.nguon === nh.nguon)
        const gop = ds.length > 1 && new Set(ds.map((n) => n.don_vi)).size === 1
        if (nh.nguon === 'gc' && !ds.length) return null
        return (
          <GridBody key={nh.nguon}>
            {noi.some((n) => n.nguon === 'gc') && (
              <GroupRow
                name={nh.ten}
                meta={ds.length > 1 ? `${ds.length} nơi` : ''}
                cols={12}
              />
            )}
            {ds.length === 0 && (
              <GridRow>
                <Td colSpan={12}>
                  <span className={cn(CHU_NGAY, 'text-[var(--ink-2)]')}>
                    Chưa có số nào trong tuần này và tuần trước.
                  </span>
                </Td>
              </GridRow>
            )}
            {ds.flatMap((n) => {
              const cuoi = cuoiCua(d, n)
              return [
                <GridRow key={n.khoa}>
                  <Td>{chu(`${n.noi} (${n.don_vi})`, 'font-semibold')}</Td>
                  <Td />
                  {o7(n.ngay)}
                  <Td num sep>
                    {n.ma.length ? (
                      <b className={cn(CHU_NGAY, 'font-semibold')}>{so(n.tong)}</b>
                    ) : (
                      <Mo title="Tuần này chưa có số ghi">–</Mo>
                    )}
                  </Td>
                  <Td num>
                    <span className={CHU_NGAY}>{so(n.truoc)}</span>
                  </Td>
                  <Td num>{cuoi ? ngayGon(cuoi, d.today) : ''}</Td>
                </GridRow>,
                ...n.ma.flatMap((m) => {
                  const on = mo.has(m.khoa)
                  return [
                    <GridRow key={m.khoa}>
                      <Td>
                        <span className="flex items-center gap-1 pl-3">
                          <NutMo mo={on} ten={m.ma} onBat={() => onBat(m.khoa)} />
                          <Link
                            href={duongMa(m.lsx.id, m.ma)}
                            className={cn(
                              CHU_NGAY,
                              'text-[var(--act-text)] hover:underline',
                            )}
                          >
                            {m.ma}
                          </Link>
                          <span className={cn(CHU_NGAY, 'text-[var(--ink-3)]')}>
                            {m.cum.length} {n.don_vi === 'chi tiết' ? 'chi tiết' : 'cụm'}
                          </span>
                        </span>
                      </Td>
                      <Td>{chu(m.lsx.code, '')}</Td>
                      {o7(m.ngay)}
                      <Td num sep>
                        <span className={CHU_NGAY}>{so(m.tong)}</span>
                      </Td>
                      <Td />
                      <Td />
                    </GridRow>,
                    ...(on
                      ? m.cum.map((c) => (
                          <GridRow key={`${m.khoa}|${c.ten}`}>
                            <Td colSpan={2}>{chu(c.ten, 'pl-14 text-[var(--ink-2)]')}</Td>
                            {o7(c.ngay)}
                            <Td num sep>
                              <span className={CHU_NGAY}>{so(c.tong)}</span>
                            </Td>
                            <Td />
                            <Td />
                          </GridRow>
                        ))
                      : []),
                  ]
                }),
              ]
            })}
            {gop && (
              <GridRow>
                <Td colSpan={2}>
                  {chu(`Cộng ${nh.ten.toLowerCase()}`, 'font-semibold')}
                </Td>
                {o7(congTuan(ds))}
                <Td num sep>
                  <b className={cn(CHU_NGAY, 'font-semibold')}>
                    {so(ds.reduce((a, n) => a + n.tong, 0))}
                  </b>
                </Td>
                <Td num>
                  <span className={CHU_NGAY}>
                    {so(ds.reduce((a, n) => a + n.truoc, 0))}
                  </span>
                </Td>
                <Td />
              </GridRow>
            )}
            {nh.nguon === 'to' && nghi.length > 0 && (
              <GridRow>
                <Td colSpan={12}>{chu(cauNghi(d, nghi), 'text-[var(--ink-2)]')}</Td>
              </GridRow>
            )}
          </GridBody>
        )
      })}
      {soVoiTruoc(d, noi).map((x) => (
        <GridBody key={x.don_vi}>
          <GroupRow name="So với tuần trước" meta={x.don_vi} cols={12} />
          <GridRow>
            <Td colSpan={2}>{chu('Tuần trước', '')}</Td>
            {x.truoc.map((n, i) => (
              <Td key={THU[i]} num sep={i === 0}>
                <Ngay n={n} sau={false} />
              </Td>
            ))}
            <Td num sep>
              <span className={CHU_NGAY}>{so(x.truoc_tong)}</span>
            </Td>
            <Td />
            <Td />
          </GridRow>
          {x.ky && (
            <GridRow>
              <Td colSpan={2}>{chu(`Chênh lệch ${x.ky}`, 'font-semibold')}</Td>
              {x.lech.map((n, i) => (
                <Td key={THU[i]} num sep={i === 0}>
                  <Lech n={n} />
                </Td>
              ))}
              <Td num sep>
                <Lech n={x.lech_tong} />
              </Td>
              <Td />
              <Td />
            </GridRow>
          )}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheTuan({ d, noi, nghi, mo, onBat }: Props) {
  const bay = (t: SlTuan) => (
    <div className="mt-2 grid grid-cols-7 gap-1 text-center">
      {t.map((n, i) => (
        <div key={THU[i]} className="min-w-0">
          <div className="text-k-sm text-[var(--ink-3)]">{THU[i]}</div>
          <div className="text-k-sm tabular-nums">
            <Ngay n={n} sau={d.ngay[i] > d.today} />
          </div>
        </div>
      ))}
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      {NHOM.map((nh) => {
        const ds = noi.filter((n) => n.nguon === nh.nguon)
        if (nh.nguon === 'gc' && !ds.length) return null
        return (
          <section key={nh.nguon}>
            <h2 className="text-k-body mb-1.5 font-semibold">{nh.ten}</h2>
            {ds.length === 0 && (
              <p className="text-k-body text-[var(--ink-2)]">
                Chưa có số nào trong tuần này và tuần trước.
              </p>
            )}
            <ul className="flex flex-col gap-2">
              {ds.map((n) => (
                <li
                  key={n.khoa}
                  className="border border-[var(--line)] bg-[var(--surface-card)] p-3"
                >
                  <div className="text-k-lg flex items-baseline justify-between gap-2 font-semibold">
                    <span className="min-w-0 break-words">{n.noi}</span>
                    <span className="shrink-0 tabular-nums">
                      {so(n.tong)} {n.don_vi}
                    </span>
                  </div>
                  {bay(n.ngay)}
                  {n.ma.map((m) => {
                    const on = mo.has(m.khoa)
                    return (
                      <div
                        key={m.khoa}
                        className="mt-2.5 border-t border-[var(--line)] pt-2"
                      >
                        <div className="text-k-body flex items-center gap-1">
                          <NutMo mo={on} ten={m.ma} onBat={() => onBat(m.khoa)} />
                          <Link
                            href={duongMa(m.lsx.id, m.ma)}
                            className="min-w-0 break-words text-[var(--act-text)] hover:underline"
                          >
                            {m.ma}
                          </Link>
                          <span className="ml-auto shrink-0 tabular-nums">
                            {so(m.tong)}
                          </span>
                        </div>
                        <div className="text-k-sm pl-7 text-[var(--ink-3)]">
                          {m.lsx.code}
                        </div>
                        {bay(m.ngay)}
                        {on &&
                          m.cum.map((c) => (
                            <div key={c.ten} className="mt-2 pl-7">
                              <div className="text-k-sm flex justify-between gap-2">
                                <span className="min-w-0 break-words">{c.ten}</span>
                                <span className="shrink-0 tabular-nums">
                                  {so(c.tong)}
                                </span>
                              </div>
                              {bay(c.ngay)}
                            </div>
                          ))}
                      </div>
                    )
                  })}
                </li>
              ))}
            </ul>
            {nh.nguon === 'to' && nghi.length > 0 && (
              <p className="text-k-sm mt-2 text-[var(--ink-2)]">{cauNghi(d, nghi)}</p>
            )}
          </section>
        )
      })}
      {soVoiTruoc(d, noi).map((x) => (
        <section key={x.don_vi}>
          <h2 className="text-k-body mb-1.5 font-semibold">So với tuần trước</h2>
          <div className="text-k-body border border-[var(--line)] bg-[var(--surface-card)] p-3">
            <div className="flex justify-between gap-2">
              Tuần trước
              <span className="tabular-nums">
                {so(x.truoc_tong)} {x.don_vi}
              </span>
            </div>
            {bay(x.truoc)}
            {x.ky && (
              <div className="mt-2 flex justify-between gap-2 border-t border-[var(--hair)] pt-2 font-semibold">
                Chênh lệch {x.ky}
                <Lech n={x.lech_tong} />
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
