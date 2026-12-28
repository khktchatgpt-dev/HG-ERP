import { Grid, GridBody, GridHead, GridRow, GroupRow, Td, Th } from '@/components/kit'
import { chiaNhomDon, mucDon, type TdlDon } from '@/lib/gd-tien-do-lenh'
import { PO_STATUS_LABEL, type PoStatus } from '@/lib/po-status'
import type { TienDoLenh } from '@/modules/core/exec/tien-do-lenh.service'
import { CHU_NGAY, Mo, ngayGon } from '../chung'

/** Tab ĐƠN MUA CHỜ VỀ: đơn đã qua nháp, chưa về đủ, đơn trễ nhất lên đầu. */

function HenConLai({ d }: { d: TdlDon }) {
  if (d.con == null) return <Mo title="Đơn chưa có ngày hẹn giao">chưa hẹn</Mo>
  const m = mucDon(d)
  if (m === 'tre') return <span className="text-[var(--stop)]">trễ {-d.con} ngày</span>
  if (m === 'qua_hen')
    return <span className="text-[var(--warn)]">quá {-d.con} ngày</span>
  if (d.con === 0) return <span className="text-[var(--warn)]">hôm nay</span>
  return <>còn {d.con} ngày</>
}

const tinhTrang = (d: TdlDon) =>
  d.status === 'approved'
    ? 'Đã duyệt, chưa sang Chờ giao'
    : (PO_STATUS_LABEL[d.status as PoStatus] ?? d.status)

const chu = 'font-[family-name:var(--font-sans)]'

export function BangDon({ lenh }: { lenh: TienDoLenh }) {
  const coChung = lenh.don.some((d) => d.chung.length > 0)
  return (
    <Grid minWidth={900} size="md">
      <GridHead>
        <Th width={140}>Đơn mua</Th>
        <Th>Nhà cung cấp</Th>
        <Th num width={96}>
          Hẹn giao
        </Th>
        <Th num width={120}>
          Còn lại
        </Th>
        <Th width={230}>Tình trạng</Th>
        {coChung && <Th width={220}>Mua chung cho lệnh</Th>}
      </GridHead>
      {chiaNhomDon(lenh.don).map((n) => (
        <GridBody key={n.ten}>
          <GroupRow name={n.ten} meta={`${n.don.length} đơn`} cols={coChung ? 6 : 5} />
          {n.don.map((d) => (
            <GridRow key={d.id}>
              <Td>{d.code}</Td>
              <Td>
                <span className={chu}>{d.ncc}</span>
              </Td>
              <Td num>{d.hen ? ngayGon(d.hen, lenh.today) : ''}</Td>
              <Td num>
                <span className={CHU_NGAY}>
                  <HenConLai d={d} />
                </span>
              </Td>
              <Td>
                <span className={chu}>{tinhTrang(d)}</span>
              </Td>
              {coChung && (
                <Td>
                  <span title={d.chung.join('\n')}>
                    {d.chung[0]}
                    {d.chung.length > 1 && (
                      <span className="text-[var(--ink-3)]"> +{d.chung.length - 1}</span>
                    )}
                  </span>
                </Td>
              )}
            </GridRow>
          ))}
        </GridBody>
      ))}
    </Grid>
  )
}

export function TheDon({ lenh }: { lenh: TienDoLenh }) {
  return (
    <div className="flex flex-col gap-4">
      {chiaNhomDon(lenh.don).map((n) => (
        <section key={n.ten}>
          <h2 className="text-k-body mb-1.5 flex justify-between font-semibold">
            {n.ten}
            <span className="text-k-sm font-normal text-[var(--ink-3)]">
              {n.don.length} đơn
            </span>
          </h2>
          <ul className="flex flex-col gap-2">
            {n.don.map((d) => (
              <li
                key={d.id}
                className="border border-[var(--line)] bg-[var(--surface-card)] p-3"
              >
                <div className="text-k-lg flex items-baseline justify-between gap-2 font-semibold">
                  {d.code}
                  <span className="text-k-body shrink-0">
                    <HenConLai d={d} />
                  </span>
                </div>
                <div className="text-k-body">{d.ncc}</div>
                <div className="text-k-body text-[var(--ink-3)]">
                  {d.hen && `Hẹn ${ngayGon(d.hen, lenh.today)}. `}
                  {tinhTrang(d)}
                </div>
                {d.chung.length > 0 && (
                  <div className="text-k-body text-[var(--ink-3)]">
                    Mua chung cho {d.chung.join(', ')}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
