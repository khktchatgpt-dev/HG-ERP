import { Grid, GridBody, GridHead, GridRow, Td, Th } from '@/components/kit'
import type { TienDoLenh } from '@/modules/core/exec/tien-do-lenh.service'
import { ngayGon, so } from '../chung'

/** Tab GIA CÔNG: đội khoán và điểm gia công là MỘT nhóm (chủ dự án 28/12/2026). */

const chu = 'font-[family-name:var(--font-sans)]'

export function BangGiaCong({ lenh }: { lenh: TienDoLenh }) {
  return (
    <Grid minWidth={900} size="md">
      <GridHead>
        <Th>Nơi làm</Th>
        <Th width={160}>Công đoạn</Th>
        <Th num width={120}>
          Đã giao
        </Th>
        <Th num width={120}>
          Đã nhận
        </Th>
        <Th num width={140}>
          Còn ở gia công
        </Th>
        <Th num width={90}>
          Số cuối
        </Th>
        <Th width={210}>Cần soát</Th>
      </GridHead>
      <GridBody>
        {lenh.gia_cong.map((g) => (
          <GridRow key={`${g.noi}|${g.cong_doan}|${g.don_vi}`}>
            <Td>
              <span className={chu}>{g.noi}</span>
            </Td>
            <Td>
              <span className={chu}>{g.cong_doan}</span>
            </Td>
            <Td num>
              {so(g.giao)} {g.don_vi}
            </Td>
            <Td num>{so(g.dat)}</Td>
            <Td num>{so(g.o_diem)}</Td>
            <Td num>{g.cuoi ? ngayGon(g.cuoi, lenh.today) : ''}</Td>
            <Td tone="warn">
              <span className={chu}>{g.soat}</span>
            </Td>
          </GridRow>
        ))}
      </GridBody>
    </Grid>
  )
}

export function TheGiaCong({ lenh }: { lenh: TienDoLenh }) {
  return (
    <ul className="flex flex-col gap-2">
      {lenh.gia_cong.map((g) => (
        <li
          key={`${g.noi}|${g.cong_doan}|${g.don_vi}`}
          className="text-k-body border border-[var(--line)] bg-[var(--surface-card)] p-3"
        >
          <div className="text-k-lg flex items-baseline justify-between gap-2 font-semibold">
            {g.noi}
            <span className="text-k-body shrink-0 font-normal">{g.cong_doan}</span>
          </div>
          <div>
            Giao {so(g.giao)}, nhận {so(g.dat)}, còn ở gia công {so(g.o_diem)} {g.don_vi}
          </div>
          {g.cuoi && (
            <div className="text-[var(--ink-3)]">
              Số cuối {ngayGon(g.cuoi, lenh.today)}
            </div>
          )}
          {g.soat && <div className="text-[var(--warn)]">{g.soat}</div>}
        </li>
      ))}
    </ul>
  )
}
