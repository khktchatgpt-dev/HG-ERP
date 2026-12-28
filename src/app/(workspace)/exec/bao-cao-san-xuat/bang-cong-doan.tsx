import { Grid, GridBody, GridHead, GridRow, Td, Th } from '@/components/kit'
import { binhQuan, type BcSo } from '@/lib/gd-bao-cao'
import { cn } from '@/lib/utils'
import type { BaoCaoSx } from '@/modules/core/exec/bao-cao-sx.service'
import { CHU_NGAY, so } from '../production/chung'
import { Khung, LkLenh } from './khung'

/** Mục THEO CÔNG ĐOẠN: sản lượng kỳ này cạnh kỳ trước, tách theo từng lệnh. */
const o = (s: BcSo, dam: boolean, sep = true) => {
  const lop = cn(CHU_NGAY, dam && 'font-semibold')
  const tb = binhQuan(s)
  return [
    <Td key={`q${sep}`} num sep>
      <span className={lop}>{s.qty ? so(s.qty) : null}</span>
    </Td>,
    <Td key="n" num>
      <span className={lop}>{s.ngay || null}</span>
    </Td>,
    <Td key="b" num>
      <span className={lop}>{tb == null ? null : so(tb)}</span>
    </Td>,
  ]
}

export function BangCongDoan({ d }: { d: BaoCaoSx }) {
  const ky = d.ky.kieu === 'thang' ? 'tháng' : 'tuần'
  return (
    <>
      <Khung>
        <Grid minWidth={900} size="md">
          <GridHead
            groups={
              <>
                <Th rows={2}>Công đoạn, lệnh</Th>
                <Th rows={2} width={90}>
                  Đơn vị
                </Th>
                <Th group sep span={3}>
                  {`Trong ${ky}`}
                </Th>
                <Th group sep span={3}>
                  {ky === 'tháng' ? 'Tháng trước' : 'Tuần trước'}
                </Th>
              </>
            }
          >
            {['nay', 'truoc'].flatMap((k) => [
              <Th key={`${k}q`} num sep width={104}>
                Số lượng
              </Th>,
              <Th key={`${k}n`} num width={104}>
                Số ngày ghi
              </Th>,
              <Th key={`${k}b`} num width={132}>
                Bình quân ngày
              </Th>,
            ])}
          </GridHead>
          {d.cong_doan.map((c) => (
            <GridBody key={c.khoa}>
              <GridRow>
                <Td>
                  <b className={cn(CHU_NGAY, 'font-semibold')}>{c.cd}</b>
                </Td>
                <Td>
                  <span className={CHU_NGAY}>{c.don_vi}</span>
                </Td>
                {o(c.nay, true)}
                {o(c.truoc, true, false)}
              </GridRow>
              {c.lenh.map((l) => (
                <GridRow key={l.id}>
                  <Td>
                    <span className="pl-5">
                      <LkLenh id={l.id} code={l.code} />
                    </span>
                  </Td>
                  <Td />
                  {o(l.nay, false)}
                  {o(l.truoc, false, false)}
                </GridRow>
              ))}
            </GridBody>
          ))}
        </Grid>
      </Khung>
      <div className="flex flex-col gap-4 px-[var(--gutter)] py-3 md:hidden">
        {d.cong_doan.map((c) => (
          <section
            key={c.khoa}
            className="border border-[var(--line)] bg-[var(--surface-card)] px-3 py-2.5"
          >
            <table className="text-k-body w-full tabular-nums">
              <thead>
                <tr>
                  <th className="text-left font-semibold">{`${c.cd} (${c.don_vi})`}</th>
                  <th className="text-right font-normal">{`Trong ${ky}`}</th>
                  <th className="pl-2 text-right font-normal">Kỳ trước</th>
                </tr>
              </thead>
              <tbody>
                {[
                  { ten: 'Tổng', a: so(c.nay.qty), b: so(c.truoc.qty) },
                  { ten: 'Số ngày ghi', a: so(c.nay.ngay), b: so(c.truoc.ngay) },
                  {
                    ten: 'Bình quân ngày',
                    a: so(binhQuan(c.nay) ?? 0),
                    b: so(binhQuan(c.truoc) ?? 0),
                  },
                ].map((r) => (
                  <tr key={r.ten} className="border-t border-[var(--hair)]">
                    <td className="py-0.5">{r.ten}</td>
                    <td className="text-right font-semibold">{r.a}</td>
                    <td className="text-right">{r.b}</td>
                  </tr>
                ))}
                {c.lenh.map((l) => (
                  <tr key={l.id} className="border-t border-[var(--hair)]">
                    <td className="py-0.5">
                      <LkLenh id={l.id} code={l.code} />
                    </td>
                    <td className="text-right">{so(l.nay.qty)}</td>
                    <td className="text-right">{so(l.truoc.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </>
  )
}
