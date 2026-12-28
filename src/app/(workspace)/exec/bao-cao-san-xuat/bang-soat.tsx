import type { ReactNode } from 'react'
import { Grid, GridBody, GridHead, GridRow, Td, Th } from '@/components/kit'
import type { BcDu, BcLech } from '@/lib/gd-bao-cao'
import { cn } from '@/lib/utils'
import type { BaoCaoSx } from '@/modules/core/exec/bao-cao-sx.service'
import { CHU_NGAY, ngayGon, so } from '../production/chung'
import { Khung, LkLenh, LkMa } from './khung'

/** Ba mục soát: HÀNG DƯ, SỔ LỆCH, HÀNG LỖI. Mỗi chỗ một dòng, số lớn nhất trước. */

const Chu = ({ children }: { children: ReactNode }) => (
  <span className={CHU_NGAY}>{children}</span>
)
const Nhan = ({ children }: { children: ReactNode }) => (
  <span className={cn(CHU_NGAY, 'font-semibold text-[var(--warn)]')}>{children}</span>
)

type The = {
  khoa: string
  lsx: { id: string; code: string }
  ma: string
  ten: string
  so: ReactNode
  phu: string
}
const DsThe = ({ ds }: { ds: The[] }) => (
  <ul className="divide-y divide-[var(--hair)] px-[var(--gutter)] md:hidden">
    {ds.map((x) => (
      <li key={x.khoa} className="text-k-body py-2.5">
        <div className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 break-words">{x.ten}</span>
          <span className="shrink-0">{x.so}</span>
        </div>
        <div className="text-[var(--ink-2)]">{x.phu}</div>
        <div className="flex flex-wrap gap-x-3">
          <LkMa id={x.lsx.id} ma={x.ma} />
          <LkLenh id={x.lsx.id} code={x.lsx.code} />
        </div>
      </li>
    ))}
  </ul>
)

const DauDong = ({ x }: { x: { lsx: The['lsx']; ma: string; ten: string } }) => (
  <>
    <Td>
      <LkLenh id={x.lsx.id} code={x.lsx.code} />
    </Td>
    <Td>
      <LkMa id={x.lsx.id} ma={x.ma} />
    </Td>
    <Td>
      <Chu>{x.ten}</Chu>
    </Td>
  </>
)
const DauCot = () => (
  <>
    <Th width={160}>Lệnh</Th>
    <Th width={140}>Mã</Th>
    <Th>Cụm, chi tiết</Th>
  </>
)

export function BangDu({ ds }: { ds: BcDu[] }) {
  return (
    <>
      <Khung>
        <Grid minWidth={960} size="md">
          <GridHead>
            <DauCot />
            <Th width={110}>Công đoạn</Th>
            <Th width={76}>Đơn vị</Th>
            <Th num width={96}>
              Cần
            </Th>
            <Th num width={96}>
              Đã ghi
            </Th>
            <Th num width={96}>
              Dư
            </Th>
          </GridHead>
          <GridBody>
            {ds.map((x) => (
              <GridRow key={x.khoa}>
                <DauDong x={x} />
                <Td>
                  <Chu>{x.cd}</Chu>
                </Td>
                <Td>
                  <Chu>{x.don_vi}</Chu>
                </Td>
                <Td num>
                  <Chu>{so(x.can)}</Chu>
                </Td>
                <Td num>
                  <Chu>{so(x.lam)}</Chu>
                </Td>
                <Td num>
                  <Nhan>{so(x.du)}</Nhan>
                </Td>
              </GridRow>
            ))}
          </GridBody>
        </Grid>
      </Khung>
      <DsThe
        ds={ds.map((x) => ({
          ...x,
          so: (
            <Nhan>
              dư {so(x.du)} {x.don_vi}
            </Nhan>
          ),
          phu: `${x.cd}: cần ${so(x.can)}, đã ghi ${so(x.lam)}`,
        }))}
      />
    </>
  )
}

export function BangLech({ ds }: { ds: BcLech[] }) {
  return (
    <>
      <Khung>
        <Grid minWidth={980} size="md">
          <GridHead>
            <DauCot />
            <Th width={76}>Đơn vị</Th>
            <Th num width={150}>
              Công đoạn trước
            </Th>
            <Th num width={150}>
              Công đoạn sau
            </Th>
            <Th num width={96}>
              Lệch
            </Th>
          </GridHead>
          <GridBody>
            {ds.map((x) => (
              <GridRow key={x.khoa}>
                <DauDong x={x} />
                <Td>
                  <Chu>{x.don_vi}</Chu>
                </Td>
                <Td num>
                  <Chu>
                    {x.truoc} {so(x.so_truoc)}
                  </Chu>
                </Td>
                <Td num>
                  <Chu>
                    {x.sau} {so(x.so_sau)}
                  </Chu>
                </Td>
                <Td num>
                  <Nhan>{so(x.lech)}</Nhan>
                </Td>
              </GridRow>
            ))}
          </GridBody>
        </Grid>
      </Khung>
      <DsThe
        ds={ds.map((x) => ({
          ...x,
          so: (
            <Nhan>
              lệch {so(x.lech)} {x.don_vi}
            </Nhan>
          ),
          phu: `${x.truoc} ${so(x.so_truoc)}, ${x.sau} ${so(x.so_sau)}`,
        }))}
      />
    </>
  )
}

export function BangLoi({ d }: { d: BaoCaoSx }) {
  const nhan = new Map(d.cot.map((c) => [c.code, c.label]))
  const ds = d.loi.map((x, i) => ({ ...x, khoa: String(i), ten: x.cum }))
  return (
    <>
      <Khung>
        <Grid minWidth={960} size="md">
          <GridHead>
            <Th num width={80}>
              Ngày
            </Th>
            <DauCot />
            <Th width={110}>Công đoạn</Th>
            <Th width={170}>Nơi làm</Th>
            <Th num width={110}>
              Đạt
            </Th>
            <Th num width={110}>
              Lỗi
            </Th>
          </GridHead>
          <GridBody>
            {ds.map((x) => (
              <GridRow key={x.khoa}>
                <Td num>
                  <Chu>{ngayGon(x.ngay, d.today)}</Chu>
                </Td>
                <DauDong x={x} />
                <Td>
                  <Chu>{nhan.get(x.cd) ?? x.cd}</Chu>
                </Td>
                <Td>
                  <Chu>{x.noi}</Chu>
                </Td>
                <Td num>
                  <Chu>
                    {so(x.qty)} {x.don_vi}
                  </Chu>
                </Td>
                <Td num>
                  <Nhan>{so(x.loi)}</Nhan>
                </Td>
              </GridRow>
            ))}
          </GridBody>
        </Grid>
      </Khung>
      <DsThe
        ds={ds.map((x) => ({
          ...x,
          so: (
            <Nhan>
              lỗi {so(x.loi)} {x.don_vi}
            </Nhan>
          ),
          phu: `${ngayGon(x.ngay, d.today)}, ${nhan.get(x.cd) ?? x.cd}, ${x.noi}`,
        }))}
      />
    </>
  )
}
